// VibeLife server: one Express + Socket.IO process holds the whole game.
//
//   /play        player phones (public/play.html, table.js for several players per phone)
//   /dash        dashboard for the TV, /admin game master console (public/index.html, display.js)
//   /about       components and licenses;  /api/join-info  QR code and addresses;  /healthz
//
// The state (players, life, commander damage, turns, settings) lives in memory, is sent to every
// client after each change (publicState) and saved to STATE_FILE. Players identify by a secret
// token kept on their device; the console needs the admin PIN. Every socket action is written to
// the action log (LOG_DIR). Environment variables: see docs/setup.md.
'use strict';

const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');
const express = require('express');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const VL = require('./public/common.js');
const AVATARS = require('./public/avatars.js');
const I18N = require('./public/i18n.js');

const PORT = Number(process.env.PORT) || 3000;
// A PIN from the environment wins; otherwise the game master sets one on first start (stored hashed in PIN_FILE).
const ENV_PIN = process.env.ADMIN_PIN ? String(process.env.ADMIN_PIN) : null;
const MIN_PIN = 4;
const PUBLIC_URL = process.env.PUBLIC_URL || '';
// Extra names the server may be reached by (besides IP addresses, localhost, names without a dot
// and the local network endings, see hostAllowed): "game.example.net,.myhome" (".x" = any name ending in .x).
const ALLOWED_HOSTS = String(process.env.ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
// Set by the Dockerfile: the container's own network address is useless for phones.
const IN_CONTAINER = /^(1|true|yes)$/i.test(process.env.VIBELIFE_CONTAINER || '');
const STATE_FILE = process.env.STATE_FILE || path.join(__dirname, 'data', 'state.json');
const PIN_FILE = process.env.PIN_FILE || path.join(path.dirname(STATE_FILE), 'admin.json');
// Action log: every event of every client, printed and written to LOG_DIR (rotated).
const LOG_DIR = process.env.LOG_DIR || path.join(path.dirname(STATE_FILE), 'logs');
const LOG_MAX_BYTES = Number(process.env.LOG_MAX_BYTES) || 5 * 1024 * 1024; // per file (override for tests)
const LOG_FILES = 10; // vibelife.log + vibelife.1.log … vibelife.9.log
// Local name in the network (mDNS/Bonjour): http://<name>.local. MDNS_NAME is the default, a name
// set in the console wins. Off in a container unless set (it only works there with host networking).
// Returns the name, '' for off, or null when the value is not a valid name.
function mdnsName(v) {
  const s = String(v ?? '').trim().toLowerCase().replace(/\.local\.?$/, '');
  if (/^(|0|false|no|off)$/.test(s)) return '';
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s) ? s : null;
}
const MDNS_DEFAULT = mdnsName(process.env.MDNS_NAME ?? (IN_CONTAINER ? '' : 'vibelife')) || '';
// Open the console in the default browser on start (OPEN_BROWSER=0 turns it off).
const OPEN_BROWSER = !/^(0|false|no|off)$/i.test(process.env.OPEN_BROWSER || '');

// Version of this server (package.json). Pages reload when it changes; a saved session from another
// version is not offered for restore.
const VERSION = require('./package.json').version;

const MAX_PLAYERS = 8;
const MAX_TEAMS = 4;
const MAX_NAME = 28;
const PALETTE = [
  { id: 'red', name: 'Red', hex: '#b52a22' },
  { id: 'pink', name: 'Pink', hex: '#b8326a' },
  { id: 'purple', name: 'Purple', hex: '#82309a' },
  { id: 'violet', name: 'Violet', hex: '#5a3aa6' },
  { id: 'indigo', name: 'Indigo', hex: '#2f3f95' },
  { id: 'blue', name: 'Blue', hex: '#1f62b0' },
  { id: 'sky', name: 'Light blue', hex: '#3a8fcf' },
  { id: 'cyan', name: 'Cyan', hex: '#16929e' },
  { id: 'teal', name: 'Teal', hex: '#17705f' },
  { id: 'green', name: 'Green', hex: '#2e7d3a' },
  { id: 'lightgreen', name: 'Light green', hex: '#6b9b2f' },
  { id: 'lime', name: 'Lime', hex: '#a3a52a' },
  { id: 'yellow', name: 'Yellow', hex: '#d4a22a' },
  { id: 'orange', name: 'Orange', hex: '#c8621c' },
  { id: 'brown', name: 'Brown', hex: '#7a4a2a' },
  { id: 'grey', name: 'Grey', hex: '#747a86' },
];
const COLOR_IDS = new Set(PALETTE.map((c) => c.id));
const AVATAR_IDS = new Set(AVATARS.ids);
// Game modes (formats): one JSON file each in GAMEMODES_DIR (gamemodes/, see gamemodes/README.md),
// read at start. The file name is the id. 'custom' = life set by hand, always offered.
// Names come from the files; the pages translate only the custom format by id (public/i18n.js).
const GAMEMODES_DIR = process.env.GAMEMODES_DIR || path.join(__dirname, 'gamemodes');
const FORMATS = loadGameModes(GAMEMODES_DIR);
const formatById = (id) => FORMATS.find((f) => f.id === id);

// Reads and checks the mode files; a file that is not valid is skipped with a warning.
// Returns [{ id, name, life, shared }] sorted by "order", then name, with 'custom' last.
function loadGameModes(dir) {
  const modes = [];
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  } catch (e) {
    console.warn(`Game modes: cannot read ${dir} (${e.code || e.message}), only the custom life total is offered.`);
  }
  for (const file of files) {
    const id = file.slice(0, -'.json'.length);
    const skip = (why) => console.warn(`Game modes: ${file} skipped: ${why}.`);
    if (!/^[a-z0-9-]{1,40}$/.test(id) || id === 'custom') { skip('the file name must be lowercase letters, digits and - (not "custom")'); continue; }
    let m;
    try {
      m = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    } catch (e) {
      skip(`not valid JSON (${e.message})`);
      continue;
    }
    if (!m || typeof m !== 'object' || Array.isArray(m)) { skip('not a JSON object'); continue; }
    const name = typeof m.name === 'string' ? m.name.trim().slice(0, 80) : '';
    if (!name) { skip('"name" is missing'); continue; }
    if (!Number.isInteger(m.life) || m.life < 1 || m.life > 999) { skip('"life" must be a whole number from 1 to 999'); continue; }
    if (m.sharedLife !== undefined && typeof m.sharedLife !== 'boolean') { skip('"sharedLife" must be true or false'); continue; }
    if (m.order !== undefined && !Number.isFinite(m.order)) { skip('"order" must be a number'); continue; }
    modes.push({ id, name, life: m.life, shared: m.sharedLife === true, order: m.order ?? Infinity });
  }
  modes.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  return [...modes.map(({ order, ...m }) => m), { id: 'custom', name: 'Custom life total', life: null }];
}
const TABLE_SHAPES = ['round', 'rect', 'square'];

// ---------------------------------------------------------------- state

function freshState() {
  return {
    version: VERSION, // server version that wrote this state
    phase: 'lobby', // 'lobby' | 'running'
    // turnTimer: null = no turn tracking, 0 = turns without time limit, otherwise seconds per turn
    settings: { format: 'commander', startingLife: 40, sharedLife: false, cmdAffectsLife: true, autoStart: true, animations: true, turnTimer: null, language: 'en' },
    // cmd: damage received per opposing commander; key fromId = first commander, fromId + ':2' = second
    // (only for an opponent with partner = true, i.e. two commanders)
    players: [], // { id, token, name, color, team (1..MAX_TEAMS or null), partner, life, cmd: { [key]: n } }
    startPlayerId: null,
    round: 0, // increments on every start, lets displays play the draw animation once
    // One seat per player; x/y = position (0..1) around the table, pid = player sitting there.
    table: { shape: 'square', seats: [] },
    turn: freshTurn(),
  };
}

// status: 'off' | 'seating' (game master arranges the table) | 'confirm' (players confirm the order one by one)
//         | 'running' (turns are being played)
function freshTurn() {
  return { status: 'off', order: [], confirmed: 0, active: 0, startedAt: 0, combatAt: 0, number: 0, issue: null };
}

// A session saved before the restart that still has players waits here until the game master
// chooses in the console whether to continue it or to start a new one: { state, savedAt }.
let pendingRestore = null;
let state = initialState();

function initialState() {
  const saved = loadState();
  if (!saved) return freshState();
  // After an update a new session always starts (settings and table shape are kept): old logins and
  // game data may not fit the new version.
  if (saved.state.version !== VERSION) {
    console.log(`Saved session is from version ${saved.state.version || 'unknown'}, this is ${VERSION}: starting a new session.`);
    return newSession(saved.state);
  }
  if (!saved.state.players.length) return saved.state; // nothing worth asking about, keep the settings
  pendingRestore = saved;
  return newSession(saved.state);
}

// ---------- admin PIN
function loadPin() {
  try {
    const r = JSON.parse(fs.readFileSync(PIN_FILE, 'utf8'));
    return r && r.salt && r.hash ? r : null;
  } catch {
    return null;
  }
}
let pinRecord = ENV_PIN ? null : loadPin();
const pinMissing = () => !ENV_PIN && !pinRecord;
const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32);
function checkPin(pin) {
  if (pin === undefined || pin === null || pin === '') return false;
  if (ENV_PIN) {
    const a = Buffer.from(String(pin)), b = Buffer.from(ENV_PIN);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (!pinRecord) return false;
  return crypto.timingSafeEqual(hashPin(pin, Buffer.from(pinRecord.salt, 'hex')), Buffer.from(pinRecord.hash, 'hex'));
}
function savePin(pin) {
  const salt = crypto.randomBytes(16);
  const rec = { salt: salt.toString('hex'), hash: hashPin(pin, salt).toString('hex'), createdAt: new Date().toISOString() };
  fs.mkdirSync(path.dirname(PIN_FILE), { recursive: true });
  fs.writeFileSync(PIN_FILE, JSON.stringify(rec), { mode: 0o600 });
  pinRecord = rec;
}
// A first PIN handed over by the program that starts the server (the Android TV app asks for it
// before its first start). Only used while no PIN is stored; it is removed from the environment.
const INITIAL_PIN = process.env.INITIAL_PIN ? String(process.env.INITIAL_PIN) : '';
delete process.env.INITIAL_PIN;
if (pinMissing() && INITIAL_PIN.length >= MIN_PIN && INITIAL_PIN.length <= 64) {
  try {
    savePin(INITIAL_PIN);
  } catch (e) {
    console.error('The first PIN could not be saved:', e.message);
  }
}
// Requests from the server machine itself (the console opens there on start). The Host header
// has to name localhost as well: a web page that rebinds its own domain to 127.0.0.1 (DNS
// rebinding) connects from a local address but keeps its domain in Host. Requests that came
// through a reverse proxy (X-Forwarded-For) are never local.
const isLocalAddress = (a) => /^(::1|127\.\d+\.\d+\.\d+|::ffff:127\.\d+\.\d+\.\d+)$/.test(String(a || ''));
const isLocalHost = (host) => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/i.test(String(host || ''));
const isLocalRequest = (handshake) =>
  isLocalAddress(handshake.address) && isLocalHost(handshake.headers.host) && !handshake.headers['x-forwarded-for'];

// ---------- PIN attempts: after MAX_PIN_FAILS wrong PINs from one address, wait (doubling, max 15 min)
const MAX_PIN_FAILS = 5;
const pinFails = new Map(); // address -> { count, until }
function pinLockSeconds(addr) {
  const f = pinFails.get(addr);
  return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0;
}
function pinFailed(addr) {
  const f = pinFails.get(addr) || { count: 0, until: 0 };
  f.count += 1;
  if (f.count >= MAX_PIN_FAILS) f.until = Date.now() + Math.min(15 * 60, 30 * 2 ** (f.count - MAX_PIN_FAILS)) * 1000;
  pinFails.set(addr, f);
}

function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const base = freshState();
    const settings = { ...base.settings, ...(s.settings || {}) };
    // Unknown values (e.g. a format that no longer exists) fall back to working ones.
    if (!formatById(settings.format)) settings.format = settings.startingLife === 20 ? 'life20' : 'custom';
    if (!I18N.ids.includes(settings.language)) settings.language = base.settings.language;
    if (settings.mdnsName !== undefined && (typeof settings.mdnsName !== 'string' || mdnsName(settings.mdnsName) === null)) delete settings.mdnsName;
    settings.sharedLife = !!settings.sharedLife;
    settings.autoStart = settings.autoStart !== false;
    delete settings.seatsPerDevice; // old setting: players now add seats on their phone themselves
    const st = { ...base, ...s, settings };
    syncSeats(st);
    for (const p of st.players) if (!AVATAR_IDS.has(p.avatar)) p.avatar = freeAvatar(st);
    for (const p of st.players) p.partner = !!p.partner;
    return { state: st, savedAt: fs.statSync(STATE_FILE).mtimeMs };
  } catch {
    return null;
  }
}

// Empty session that keeps the game master's settings and table shape.
function newSession(old) {
  const st = freshState();
  st.settings = old.settings;
  st.round = old.round || 0;
  st.table.shape = old.table.shape;
  return st;
}

// Keep exactly one seat per player. When the count changes, the seats are laid out anew
// (custom positions are lost) but everybody keeps their place in the clockwise order.
function syncSeats(st = state) {
  if (!st.table || !Array.isArray(st.table.seats)) st.table = { shape: 'square', seats: [] };
  if (!TABLE_SHAPES.includes(st.table.shape)) st.table.shape = 'square';
  const ids = new Set(st.players.map((p) => p.id));
  const seen = new Set();
  for (const seat of st.table.seats) {
    if (!ids.has(seat.pid) || seen.has(seat.pid)) seat.pid = null;
    if (seat.pid) seen.add(seat.pid);
  }
  const n = st.players.length;
  if (st.table.seats.length === n) return;
  const order = VL.seatOrder(st.table).map((x) => x.pid);
  while (order.length > n) {
    const empty = order.lastIndexOf(null);
    order.splice(empty >= 0 ? empty : order.length - 1, 1);
  }
  while (order.length < n) order.push(null);
  st.table.seats = VL.tableLayout(st.table.shape, n).map((pos, i) => ({ ...pos, pid: order[i] }));
}

// ---------------------------------------------------------------- turns

// After the start player is known: ask the players to confirm the order, or wait for the game master to seat everybody.
function initTurns() {
  state.turn = freshTurn();
  if (state.phase !== 'running' || !VL.turnsOn(state)) return;
  if (!state.startPlayerId) return; // turns begin once the starting player is drawn
  if (VL.seatingComplete(state)) beginConfirm(state.startPlayerId);
  else state.turn.status = 'seating';
}

// Fix the order clockwise from startId and let the players confirm it, starting with startId.
function beginConfirm(startId) {
  const t = state.turn;
  t.order = VL.orderFrom(state, startId);
  t.status = 'confirm';
  t.confirmed = 0;
  t.active = 0;
  t.issue = null;
}

// A new turn (or a timer restart): the clock starts from now, outside the combat phase.
function restartClock(t) {
  t.startedAt = Date.now();
  t.combatAt = 0;
}

// Combat phase: the turn timer stands still (combatAt = when it was paused) until combat ends;
// then the paused time is added to the turn.
function setCombat(on) {
  const t = state.turn;
  const now = Date.now();
  if (on && !t.combatAt) t.combatAt = now;
  if (!on && t.combatAt) {
    t.startedAt += now - t.combatAt;
    t.combatAt = 0;
  }
}

function startTurns() {
  const t = state.turn;
  t.status = 'running';
  t.active = 0;
  restartClock(t);
  t.number = t.number || 1;
}

// Pass the turn to the next (or previous) player who is still in the game.
function stepTurn(dir) {
  const t = state.turn;
  const n = t.order.length;
  if (t.status !== 'running' || !n) return;
  let i = t.active;
  for (let k = 0; k < n; k++) {
    i = (i + dir + n) % n;
    const p = findPlayer(t.order[i]);
    if (p && !VL.isDead(p, state)) break;
  }
  if (dir > 0 && i <= t.active) t.number += 1;
  if (dir < 0 && i >= t.active) t.number = Math.max(1, t.number - 1);
  t.active = i;
  restartClock(t);
}

// The seating changed: an order that is being confirmed has to be confirmed again.
function seatingChanged() {
  const t = state.turn;
  if (t.status === 'confirm') beginConfirm(t.order[0]);
}

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    fs.mkdir(path.dirname(STATE_FILE), { recursive: true }, () => {
      fs.writeFile(STATE_FILE, JSON.stringify(state), { mode: 0o600 }, () => {});
    });
  }, 300);
}

// Writes a pending save right away (the desktop app calls it before quitting).
function flushSave() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state), { mode: 0o600 });
}

function publicState() {
  return {
    version: VERSION,
    localHost: mdnsHost, // e.g. 'vibelife.local' once claimed (consoles reload the addresses then)
    localName: localName(), // configured name ('' = off), shown in the console's settings
    localDefault: MDNS_DEFAULT, // from MDNS_NAME (shown as the field's placeholder)
    localError: mdnsError, // the name could not be published
    pinSetup: pinMissing(),
    pinFromEnv: !!ENV_PIN, // set by ADMIN_PIN: cannot be changed in the console
    phase: state.phase,
    settings: state.settings,
    startPlayerId: state.startPlayerId,
    round: state.round,
    maxPlayers: MAX_PLAYERS,
    maxTeams: MAX_TEAMS,
    maxName: MAX_NAME,
    avatars: AVATARS.list,
    palette: PALETTE,
    formats: FORMATS,
    table: state.table,
    turn: state.turn,
    serverNow: Date.now(),
    displays: displayCount(),
    restore: pendingRestore && {
      phase: pendingRestore.state.phase,
      players: pendingRestore.state.players.map((p) => p.name),
      savedAt: pendingRestore.savedAt,
    },
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      avatar: p.avatar,
      team: p.team || null,
      partner: !!p.partner,
      life: p.life,
      cmd: p.cmd,
      connected: connectedCount(p.id) > 0,
    })),
  };
}

function findPlayer(id) {
  return state.players.find((p) => p.id === id);
}

function cleanName(name) {
  if (typeof name !== 'string') return null;
  const n = name.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  if (!n) return null;
  return Array.from(n).slice(0, MAX_NAME).join('');
}

function colorTaken(color, exceptId) {
  return state.players.some((p) => p.color === color && p.id !== exceptId);
}

function avatarTaken(avatar, exceptId) {
  return state.players.some((p) => p.avatar === avatar && p.id !== exceptId);
}

function freeAvatar(st = state) {
  const used = new Set(st.players.map((p) => p.avatar));
  return AVATARS.ids.find((id) => !used.has(id)) || AVATARS.ids[0];
}

function clampInt(n, min, max) {
  n = Math.round(Number(n));
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

// ---------- life (Two-Headed Giant: a team shares one life total)
// The players whose life changes together with p's: the whole team in Two-Headed Giant, else p alone.
function lifeGroup(p) {
  if (!state.settings.sharedLife || !p.team) return [p];
  return state.players.filter((q) => q.team === p.team);
}
function addLife(p, delta) {
  for (const q of lifeGroup(p)) q.life += delta;
}
function setLife(p, value) {
  for (const q of lifeGroup(p)) q.life = value;
}
// Team mates take the team's life total (lowest current value), e.g. after a team change.
function syncSharedLife() {
  if (!state.settings.sharedLife) return;
  for (const p of state.players) {
    const group = lifeGroup(p);
    const v = Math.min(...group.map((q) => q.life));
    for (const q of group) q.life = v;
  }
}

function resetScores() {
  for (const p of state.players) {
    p.life = state.settings.startingLife;
    p.cmd = {};
  }
}

function startGame() {
  if (state.players.length === 0) return 'err.noPlayers';
  resetScores();
  // Without the automatic draw the game master draws (or the table decides) later.
  state.startPlayerId = state.settings.autoStart ? state.players[crypto.randomInt(state.players.length)].id : null;
  state.phase = 'running';
  state.round += 1;
  initTurns();
  return null;
}

// slot 2 = the opponent's second commander (only if that opponent plays two).
function changeCmd(target, fromId, delta, slot = 1) {
  const from = findPlayer(fromId);
  if (!from || fromId === target.id) return;
  if (slot === 2 && !from.partner) return;
  const key = slot === 2 ? `${fromId}:2` : fromId;
  const before = target.cmd[key] || 0;
  const after = Math.max(0, Math.min(999, before + delta));
  if (after === before) return;
  if (after === 0) delete target.cmd[key];
  else target.cmd[key] = after;
  if (state.settings.cmdAffectsLife) addLife(target, -(after - before));
}

// Switch between one and two commanders. Switching back to one drops the damage counted for the
// second commander, as if it had been counted down (life comes back when it was subtracted).
function setPartner(p, on) {
  p.partner = !!on;
  if (p.partner) return;
  for (const q of state.players) {
    const v = q.cmd[`${p.id}:2`];
    if (!v) continue;
    delete q.cmd[`${p.id}:2`];
    if (state.settings.cmdAffectsLife) addLife(q, v);
  }
}

// ---------------------------------------------------------------- server

const app = express();
app.disable('x-powered-by');
const server = http.createServer(app);

// Only names of the local network: a web page on the internet that points its own domain at the
// server's address (DNS rebinding) sends that domain in Host and is refused. Allowed are IP
// addresses, localhost, names without a dot (router DNS), names ending in a local network domain,
// this computer's name, PUBLIC_URL and ALLOWED_HOSTS. No Host header (old non-browser clients): allowed.
const LOCAL_SUFFIXES = ['.local', '.lan', '.home', '.home.arpa', '.internal', '.localdomain', '.fritz.box'];
function hostAllowed(hostHeader) {
  if (!hostHeader) return true;
  let host;
  try {
    host = new URL(`http://${hostHeader}`).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return false;
  }
  if (host.startsWith('[') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true; // IPv6 / IPv4 address
  if (host === 'localhost' || !host.includes('.')) return true;
  if (LOCAL_SUFFIXES.some((s) => host.endsWith(s))) return true;
  if (host === os.hostname().toLowerCase()) return true;
  if (PUBLIC_URL) {
    try {
      if (host === new URL(PUBLIC_URL).hostname.toLowerCase()) return true;
    } catch {}
  }
  return ALLOWED_HOSTS.some((a) => (a.startsWith('.') ? host.endsWith(a) : host === a));
}
const refusedHosts = new Set(); // log each refused name once
function refuseHost(host) {
  if (refusedHosts.size < 100 && !refusedHosts.has(host)) {
    refusedHosts.add(host);
    console.warn(`Refused a request for the address "${String(host).slice(0, 100)}": not a name of the local network. Own names: ALLOWED_HOSTS (docs/setup.md).`);
  }
}

// Same origin only: other web pages must not open a socket to the game (cross-site WebSocket).
// Requests without Origin (non-browser clients) are allowed; they cannot act for a user's browser.
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const o = new URL(origin);
    return o.host === req.headers.host || (!!PUBLIC_URL && o.origin === new URL(PUBLIC_URL).origin);
  } catch {
    return false;
  }
}
const io = new Server(server, {
  maxHttpBufferSize: 64 * 1024, // the largest message is a few hundred bytes
  allowRequest: (req, cb) => {
    if (!hostAllowed(req.headers.host)) {
      refuseHost(req.headers.host);
      return cb(null, false);
    }
    cb(null, sameOrigin(req));
  },
});

app.use((req, res, next) => {
  if (hostAllowed(req.headers.host)) return next();
  refuseHost(req.headers.host);
  res.status(403).type('text/plain').send('VibeLife only answers to addresses of the local network (see ALLOWED_HOSTS in docs/setup.md).');
});

// Security headers. Scripts only from the app itself; inline styles are needed (colours are set
// per element). Frames only from the app (the shared-phone mode frames /play).
app.use((_req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self' ws: wss:; frame-src 'none'; frame-ancestors 'none'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  next();
});

// Pages, scripts and styles are revalidated on every load (ETag), so an update reaches every device
// at once. Fonts never change and may be cached.
app.use((req, res, next) => {
  if (!req.path.startsWith('/fonts/')) res.set('Cache-Control', 'no-cache');
  next();
});
app.use(express.static(path.join(__dirname, 'public')));
// Fonts are served locally from the @fontsource packages, so the game works without internet.
app.use('/fonts', express.static(path.join(__dirname, 'node_modules', '@fontsource'), { maxAge: '30d', immutable: true }));
// sendFile with a root: only the part below public/ is checked for dotfiles. The app may live
// under a hidden folder (the Linux AppImage is mounted at /tmp/.mount_…), which would give 404.
const PUBLIC_DIR = path.join(__dirname, 'public');
// For container health checks and monitoring.
// Also tells apps that scan the network (Android TV) that this is VibeLife, which version, and its
// local name.
app.get('/healthz', (_req, res) => res.json({ ok: true, app: 'vibelife', version: VERSION, name: mdnsHost }));
app.get('/play', (_req, res) => res.sendFile('play.html', { root: PUBLIC_DIR }));
app.get('/about', (_req, res) => res.sendFile('about.html', { root: PUBLIC_DIR }));
// Same page, different mode: /dash = dashboard (display only, e.g. on the TV), /admin = game master console (laptop).
app.get(['/dash', '/admin'], (_req, res) => res.sendFile('index.html', { root: PUBLIC_DIR }));

// Interface of the default route (Linux): the one phones on the same network can reach.
function defaultRouteInterface() {
  try {
    for (const line of fs.readFileSync('/proc/net/route', 'utf8').split('\n').slice(1)) {
      const [iface, dest] = line.trim().split(/\s+/);
      if (dest === '00000000') return iface;
    }
  } catch { /* not Linux */ }
  return null;
}

// Virtual interfaces of VMs, containers and VPNs: not reachable from phones.
const VIRTUAL_IF = /docker|veth|br-|virbr|vmnet|vbox|lxcbr|lxdbr|podman|cni|flannel|tun|tap|wg|zt|tailscale|utun/i;

function lanAddress() {
  const candidates = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) candidates.push({ name, address: a.address });
    }
  }
  // The default-route interface first, then typical home-network ranges; VM/docker/VPN last.
  const route = defaultRouteInterface();
  const score = (c) =>
    (c.name === route && !VIRTUAL_IF.test(c.name) ? 10 : 0) +
    (/^192\.168\./.test(c.address) ? 3 : /^10\./.test(c.address) ? 2 : /^172\./.test(c.address) ? 1 : 0) -
    (VIRTUAL_IF.test(c.name) ? 5 : 0);
  candidates.sort((a, b) => score(b) - score(a));
  return candidates[0] ? candidates[0].address : 'localhost';
}

// ---------------------------------------------------------------- local name (mDNS)
// Answers multicast DNS queries for <name>.local with this computer's network address, so phones
// and the TV can open http://vibelife.local:3000 instead of the IP. If another device already uses
// the name, the next free one is taken (vibelife-2.local …). Needs UDP port 5353.
// Also announces the service _vibelife._tcp (DNS-SD), so apps (Android TV) find every VibeLife
// server in the network with its port and version.
const SERVICE = '_vibelife._tcp.local';
const SERVICES = '_services._dns-sd._udp.local';
let mdnsHost = null; // e.g. 'vibelife.local' once the name is ours
let mdns = null; // the running responder
let mdnsRun = 0; // counts restarts: timers of an old run do nothing
let mdnsError = null; // why the name is not available (e.g. the port is blocked)
// A server that finds its new name also answered by another device within this time gives it up.
const MDNS_YIELD_MS = 15000;

// The configured name: from the console (settings.mdnsName, '' = off) or else MDNS_NAME.
function localName() {
  const v = state.settings.mdnsName;
  return typeof v === 'string' && mdnsName(v) !== null ? mdnsName(v) : MDNS_DEFAULT;
}

function ipv4ToInt(ip) {
  return ip.split('.').reduce((n, x) => (n << 8) + Number(x), 0) >>> 0;
}

// This computer's IPv4 addresses that phones can reach (no loopback, VM, Docker or VPN interfaces).
function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (VIRTUAL_IF.test(name)) continue;
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a);
  }
  return out;
}

// Records with TTL 0 ("goodbye"): devices forget the name and the service at once.
function goodbye(host) {
  const label = host.replace(/\.local$/, '');
  return [
    ...lanAddresses().map((a) => ({ name: host, type: 'A', ttl: 0, data: a.address })),
    { name: SERVICE, type: 'PTR', ttl: 0, data: `VibeLife (${label}).${SERVICE}` },
  ];
}

// Before the process ends: say goodbye, so Android TV removes this server from its list.
function mdnsGoodbye(done) {
  if (!mdns || !mdnsHost) return done();
  const t = setTimeout(done, 300);
  mdns.respond({ answers: goodbye(mdnsHost) }, () => { clearTimeout(t); done(); });
}

// Stops the responder (saying goodbye for the claimed name) and starts it with the configured name.
function restartMdns() {
  const run = ++mdnsRun;
  if (mdns) {
    const old = mdns;
    if (mdnsHost) old.respond({ answers: goodbye(mdnsHost) }, () => old.destroy());
    else old.destroy();
    mdns = null;
  }
  if (mdnsHost) mdnsHost = null;
  mdnsError = null;
  broadcast();
  const base = localName();
  if (!base) return;
  try {
    mdns = require('multicast-dns')({ reuseAddr: true });
  } catch (e) {
    console.log(`  Local name (mDNS):     not available (${e.message})`);
    mdnsError = e.message;
    return;
  }
  const own = mdns;
  let host = null; // name being probed, then claimed
  let n = 1; // vibelife.local, vibelife-2.local …
  let conflict = null; // address of another device that answers for the name being probed
  let claimedAt = 0;
  // The address in the asker's own network first; all of them if none matches.
  const answersFor = (from) => {
    const list = lanAddresses();
    const near = list.filter((a) => a.netmask && from && (ipv4ToInt(a.address) & ipv4ToInt(a.netmask)) === (ipv4ToInt(from) & ipv4ToInt(a.netmask)));
    return (near.length ? near : list).map((a) => ({ name: host, type: 'A', ttl: 120, flush: true, data: a.address }));
  };
  // DNS-SD: the instance "VibeLife (vibelife)._vibelife._tcp.local" points to host and port.
  const instance = () => `VibeLife (${host.replace(/\.local$/, '')}).${SERVICE}`;
  const ptr = (ttl = 4500) => ({ name: SERVICE, type: 'PTR', ttl, data: instance() });
  const srvTxt = (ttl = 120) => [
    { name: instance(), type: 'SRV', ttl, flush: true, data: { port: PORT, target: host, priority: 0, weight: 0 } },
    { name: instance(), type: 'TXT', ttl: ttl * 37, flush: true, data: [`version=${VERSION}`, 'path=/dash'] },
  ];
  own.on('error', (e) => {
    console.log(`  Local name (mDNS):     not available (${e.code || e.message})`);
    try { own.destroy(); } catch {}
    if (mdns === own) { mdns = null; mdnsHost = null; mdnsError = e.code || e.message; broadcast(); }
  });
  own.on('warning', () => {});
  own.on('response', (res) => {
    if (run !== mdnsRun || !host) return;
    const theirs = (res.answers || []).filter((a) => a.type === 'A' && String(a.name).toLowerCase() === host);
    if (!theirs.length) return;
    // While probing this server does not answer yet: any answer means the name is taken.
    if (!mdnsHost) { conflict = conflict || theirs[0].data; return; }
    // Claimed: an answer with another device's address means two servers use the name. The one that
    // came last (claimed it within the last few seconds, a probe answer was lost) moves on.
    const mine = new Set(lanAddresses().map((a) => a.address));
    const other = theirs.find((a) => !mine.has(a.data));
    if (!other) return;
    if (Date.now() - claimedAt < MDNS_YIELD_MS) {
      console.log(`  Local name (mDNS):     ${host} is also used by ${other.data}, trying the next name`);
      own.respond({ answers: goodbye(host).filter((r) => r.type === 'PTR') }); // our service entry only
      mdnsHost = null;
      broadcast();
      n++;
      probe();
    } else if (!warned.has(other.data)) {
      warned.add(other.data);
      console.log(`  Local name (mDNS):     ${host} is also answered by ${other.data} (that server should use another name)`);
    }
  });
  const warned = new Set();
  own.on('query', (q, rinfo) => {
    if (run !== mdnsRun || !mdnsHost) return;
    const addr = answersFor(rinfo.address);
    if (!addr.length) return;
    const answers = [];
    const additionals = [];
    const lc = (x) => String(x.name).toLowerCase();
    const is = (x, ...types) => types.includes(x.type) || x.type === 'ANY';
    for (const x of q.questions || []) {
      if (lc(x) === mdnsHost && is(x, 'A')) answers.push(...addr);
      else if (lc(x) === SERVICE.toLowerCase() && is(x, 'PTR')) { answers.push(ptr()); additionals.push(...srvTxt(), ...addr); }
      else if (lc(x) === instance().toLowerCase() && is(x, 'SRV', 'TXT')) { answers.push(...srvTxt()); additionals.push(...addr); }
      else if (lc(x) === SERVICES && is(x, 'PTR')) answers.push({ name: SERVICES, type: 'PTR', ttl: 4500, data: SERVICE });
    }
    if (!answers.length) return;
    // Port 5353: answer to everyone (multicast); other ports are simple resolvers that want a direct reply.
    if (rinfo.port === 5353) own.respond({ answers, additionals });
    else own.respond({ id: q.id, questions: q.questions, answers, additionals }, { port: rinfo.port, address: rinfo.address });
  });
  // Ask for the name three times, 250 ms apart (one lost packet must not hide another server); if
  // nobody else answers, it is ours.
  const probe = () => {
    host = `${base}${n > 1 ? '-' + n : ''}.local`;
    conflict = null;
    const probing = host;
    const ask = (i) => {
      if (run !== mdnsRun || host !== probing || mdnsHost) return;
      own.query({ questions: [{ name: host, type: 'A' }] });
      if (i < 2) setTimeout(() => ask(i + 1), 250).unref();
    };
    ask(0);
    setTimeout(() => {
      if (run !== mdnsRun || host !== probing) return;
      if (conflict) console.log(`  Local name (mDNS):     ${host} is used by ${conflict}`);
      if (conflict && n < 9) { n++; return probe(); }
      if (conflict) { console.log('  Local name (mDNS):     all names taken'); mdnsError = 'taken'; broadcast(); return; }
      mdnsHost = host;
      claimedAt = Date.now();
      // Ask once more after 1 and 4 s: another server whose answer to the probe got lost answers
      // now, and this one moves on (see 'response').
      for (const ms of [1000, 4000]) {
        setTimeout(() => {
          if (run === mdnsRun && mdnsHost === probing) own.query({ questions: [{ name: probing, type: 'A' }] });
        }, ms).unref();
      }
      const answers = answersFor(null);
      if (answers.length) own.respond({ answers: [...answers, ptr(), ...srvTxt()] }); // announce
      console.log(`  Local name (mDNS):     http://${mdnsHost}${PORT === 80 ? '' : ':' + PORT}/`);
      broadcast(); // consoles show the new address
    }, 1000).unref();
  };
  probe();
}

// Address other devices (phones, dashboard) can reach this server at.
function baseUrl(hostHeader) {
  if (PUBLIC_URL) return PUBLIC_URL.replace(/\/+$/, '');
  let host = '', port = String(PORT);
  // Only a plain host[:port] is taken over into links and QR codes.
  const m = /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(String(hostHeader || ''));
  if (m) { host = m[1]; if (m[2]) port = m[2]; }
  // If the display was opened via localhost, phones can't use that — use the LAN IP instead.
  // In a container that IP is internal: keep the address the page was opened with.
  let useHost = host;
  if (!host || isLocalHost(host)) useHost = IN_CONTAINER ? host || 'localhost' : lanAddress();
  const portPart = port === '80' ? '' : ':' + port;
  return `http://${useHost}${portPart}`;
}

function joinUrl(hostHeader) {
  return baseUrl(hostHeader) + '/play';
}

app.get('/api/join-info', async (req, res) => {
  const url = joinUrl(req.headers.host);
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  // The local name (http://vibelife.local:3000/play) as a second way in, typed instead of scanned.
  const localUrl = mdnsHost && !PUBLIC_URL ? `http://${mdnsHost}${PORT === 80 ? '' : ':' + PORT}/play` : null;
  res.json({ url, svg, dashUrl: baseUrl(req.headers.host) + '/dash', localUrl: localUrl !== url ? localUrl : null });
});

// One-time codes that let a new device take over an existing player's seat.
// code -> { playerId, expires }. Only kept in memory; a server restart invalidates them.
const CLAIM_TTL_MS = 10 * 60 * 1000;
const claims = new Map();
function createClaim(playerId) {
  for (const [code, c] of claims) if (c.playerId === playerId || c.expires < Date.now()) claims.delete(code);
  const code = crypto.randomBytes(12).toString('base64url');
  claims.set(code, { playerId, expires: Date.now() + CLAIM_TTL_MS });
  return code;
}

// socketId -> playerId, to know who is online
const sockets = new Map();
function connectedCount(playerId) {
  let n = 0;
  for (const pid of sockets.values()) if (pid === playerId) n++;
  return n;
}

function displayCount() {
  let n = 0;
  for (const s of io.of('/').sockets.values()) if (s.data.isDisplay) n++;
  return n;
}

function broadcast() {
  io.emit('state', publicState());
  if (!pendingRestore) scheduleSave(); // keep the saved session on disk until the decision
}

// ---------------------------------------------------------------- action log
// One line per action: time, IP address, who (player/admin/dashboard), event, data, result.
// Secrets (PIN, tokens, claim codes) are never written. Files rotate at LOG_MAX_BYTES; the oldest
// of LOG_FILES is deleted.
const LOG_FILE = path.join(LOG_DIR, 'vibelife.log');
const SECRET_KEYS = new Set(['pin', 'current', 'token', 'claim', 'code']);
let logSize = -1; // -1: not opened yet; null: file logging off after an error

function logPath(n) {
  return n ? path.join(LOG_DIR, `vibelife.${n}.log`) : LOG_FILE;
}

function rotateLogs() {
  fs.rmSync(logPath(LOG_FILES - 1), { force: true });
  for (let n = LOG_FILES - 2; n >= 0; n--) {
    if (fs.existsSync(logPath(n))) fs.renameSync(logPath(n), logPath(n + 1));
  }
  logSize = 0;
}

function writeLog(line) {
  console.log(line);
  if (logSize === null) return;
  try {
    if (logSize < 0) {
      fs.mkdirSync(LOG_DIR, { recursive: true, mode: 0o700 });
      logSize = fs.existsSync(LOG_FILE) ? fs.statSync(LOG_FILE).size : 0;
    }
    const data = line + '\n';
    if (logSize > 0 && logSize + Buffer.byteLength(data) > LOG_MAX_BYTES) rotateLogs();
    fs.appendFileSync(LOG_FILE, data, { mode: 0o600 });
    logSize += Buffer.byteLength(data);
  } catch (e) {
    logSize = null;
    console.error(`Action log: cannot write to ${LOG_DIR} (${e.message}) – logging to the console only.`);
  }
}

// Server events (start, new or restored session) with the server version.
function logEvent(text) {
  writeLog(`${new Date().toISOString()} server ${text} (server v${VERSION}, Node ${process.version})`);
}

// The end of the current log file for the console's "View log" (at most maxBytes, whole lines).
function readLogTail(maxBytes = 200 * 1024) {
  try {
    const size = fs.statSync(LOG_FILE).size;
    const start = Math.max(0, size - maxBytes);
    const fd = fs.openSync(LOG_FILE, 'r');
    try {
      const buf = Buffer.alloc(size - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      let text = buf.toString('utf8');
      if (start > 0) text = text.slice(text.indexOf('\n') + 1); // drop the cut first line
      return { text, file: LOG_FILE, cut: start > 0 };
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return { text: '', file: LOG_FILE, cut: false };
  }
}

const shortIp = (a) => String(a || '?').replace(/^::ffff:/, '');

function clientIp(socket) {
  const fwd = socket.handshake.headers['x-forwarded-for'];
  // X-Forwarded-For comes from the client or a proxy and can be forged: shown next to the real peer.
  return fwd ? `${shortIp(socket.handshake.address)} (fwd ${String(fwd).slice(0, 60)})` : shortIp(socket.handshake.address);
}

function who(socket) {
  const p = findPlayer(sockets.get(socket.id));
  if (p) return `player "${p.name}" (${p.id})`;
  if (socket.data.isAdmin) return 'admin';
  if (socket.data.isDisplay) return 'dashboard';
  return 'guest';
}

// Event data for the log: secrets hidden, player ids with names, long values cut.
function logData(data) {
  if (data === undefined || data === null || typeof data === 'function') return '';
  if (typeof data !== 'object') return ' ' + JSON.stringify(String(data).slice(0, 80));
  const out = {};
  for (const [k, v] of Object.entries(data).slice(0, 12)) {
    if (SECRET_KEYS.has(k)) { out[k] = '***'; continue; }
    if (typeof v === 'string') {
      const p = /id$/i.test(k) ? findPlayer(v) : null;
      out[k] = p ? `${v} "${p.name}"` : v.slice(0, 80);
    } else if (v && typeof v === 'object') out[k] = Array.isArray(v) ? `[${v.length}]` : '{…}';
    else out[k] = v;
  }
  return ' ' + JSON.stringify(out);
}

function logResult(r) {
  if (r === undefined) return '';
  if (r && r.error) return ` → ${r.error}`;
  if (r && r.ok === false) return ' → refused';
  return ' → ok';
}

function logAction(socket, event, text) {
  writeLog(`${new Date().toISOString()} ${clientIp(socket)} ${who(socket)} ${event}${text}`);
}

// Events per socket and second; more is dropped (a phone sends a few per second at most).
const EVENTS_PER_SECOND = 20;

io.on('connection', (socket) => {
  // A faulty or hostile message must not stop the server: errors in handlers are logged and
  // answered with a generic error, so the sender doesn't wait for an answer that never comes.
  // Every event is written to the action log once it is answered (or right away, if it has no answer).
  const on = socket.on.bind(socket);
  socket.on = (event, handler) =>
    on(event, (...args) => {
      const raw = args[args.length - 1];
      const data = args.length > 1 || typeof raw !== 'function' ? args[0] : undefined;
      // Who sent it: as before the event (leave, log out), or as after it for a guest (join, log in).
      const before = who(socket);
      const text = event === 'disconnect' ? ` disconnected (${data})` : ` ${event}${logData(data)}`; // names before a kick
      let logged = false;
      const log = (r) => {
        if (logged) return;
        logged = true;
        const actor = before === 'guest' ? who(socket) : before;
        // Life changes: the new total, so the course of the game can be followed in the log.
        const p = /^player:(life|cmd)$/.test(event) ? findPlayer(sockets.get(socket.id)) : null;
        const life = p ? ` → life ${p.life}` : '';
        writeLog(`${new Date().toISOString()} ${clientIp(socket)} ${actor}${text}${logResult(r)}${life}`);
      };
      const cb = typeof raw === 'function' ? (r) => { log(r); raw(r); } : raw;
      if (typeof raw === 'function') args[args.length - 1] = cb;
      const fail = (e) => {
        console.error(`Error in ${event}:`, e);
        if (typeof cb === 'function') cb({ error: 'err.invalid' });
        else log({ error: 'err.invalid' });
      };
      try {
        const r = handler(...args);
        if (r && typeof r.then === 'function') r.then(() => log(), fail);
        else log(); // no-op if the answer was already logged
      } catch (e) {
        fail(e);
      }
    });
  let windowStart = 0, events = 0, dropped = 0;
  socket.use((packet, next) => {
    const now = Date.now();
    if (now - windowStart >= 1000) {
      if (dropped) logAction(socket, 'rate-limit', ` ${dropped} event(s) dropped`);
      windowStart = now; events = 0; dropped = 0;
    }
    if (++events > EVENTS_PER_SECOND) { dropped++; return; } // no answer, the client retries or ignores it
    next();
  });
  // The page reports the version of the files it loaded, so old cached pages show up in the log.
  const auth = socket.handshake.auth || {};
  // Empty on a browser's first visit: its files are then fresh from this server.
  const v = typeof auth.v === 'string' ? auth.v.slice(0, 20) : '';
  const client = v ? `client v${v}` : 'client first visit';
  writeLog(`${new Date().toISOString()} ${clientIp(socket)} connected (${client}, server v${VERSION}; ${String(socket.handshake.headers['user-agent'] || '').slice(0, 100)})`);

  socket.emit('state', publicState());

  const ack = (cb, payload) => typeof cb === 'function' && cb(payload);
  const currentPlayer = () => findPlayer(sockets.get(socket.id));

  // ---------- display (dashboard)
  socket.on('display:hello', () => {
    socket.data.isDisplay = true;
    broadcast();
  });

  // ---------- player
  socket.on('player:hello', (data, cb) => {
    const token = data && data.token;
    // Until the game master decides, the phone keeps its login and waits.
    if (pendingRestore) return ack(cb, { ok: false, pending: true });
    const p = token && state.players.find((x) => x.token === token);
    if (p) {
      sockets.set(socket.id, p.id);
      ack(cb, { ok: true, id: p.id });
      broadcast();
    } else {
      ack(cb, { ok: false });
    }
  });

  socket.on('player:claim', (data, cb) => {
    const code = data && typeof data.code === 'string' ? data.code : '';
    const claim = claims.get(code);
    claims.delete(code);
    const p = claim && claim.expires > Date.now() && findPlayer(claim.playerId);
    if (!p) return ack(cb, { error: 'err.claimInvalid' });
    // New token: the old device can no longer reconnect as this player.
    p.token = crypto.randomUUID();
    for (const [sid, pid] of sockets) {
      if (pid === p.id && sid !== socket.id) {
        sockets.delete(sid);
        io.to(sid).emit('replaced');
      }
    }
    sockets.set(socket.id, p.id);
    ack(cb, { ok: true, id: p.id, token: p.token });
    io.emit('claimed', { id: p.id });
    broadcast();
  });

  socket.on('player:join', (data, cb) => {
    if (pendingRestore) return ack(cb, { error: 'err.restorePending' });
    if (state.phase !== 'lobby') return ack(cb, { error: 'err.running' });
    if (state.players.length >= MAX_PLAYERS) return ack(cb, { error: 'err.maxPlayers', params: { n: MAX_PLAYERS } });
    const name = cleanName(data && data.name);
    if (!name) return ack(cb, { error: 'err.name' });
    const color = data && data.color;
    if (!COLOR_IDS.has(color)) return ack(cb, { error: 'err.color' });
    if (colorTaken(color)) return ack(cb, { error: 'err.colorTaken' });
    const avatar = data && data.avatar;
    if (!AVATAR_IDS.has(avatar)) return ack(cb, { error: 'err.avatar' });
    if (avatarTaken(avatar)) return ack(cb, { error: 'err.avatarTaken' });
    const p = {
      id: crypto.randomUUID().slice(0, 8),
      token: crypto.randomUUID(),
      name,
      color,
      avatar,
      team: null,
      partner: false,
      life: state.settings.startingLife,
      cmd: {},
    };
    state.players.push(p);
    syncSeats();
    sockets.set(socket.id, p.id);
    ack(cb, { ok: true, id: p.id, token: p.token });
    broadcast();
  });

  socket.on('player:update', (data, cb) => {
    const p = currentPlayer();
    if (!p) return ack(cb, { error: 'err.notJoined' });
    if (data && data.avatar !== undefined) {
      if (!AVATAR_IDS.has(data.avatar)) return ack(cb, { error: 'err.avatarInvalid' });
      if (avatarTaken(data.avatar, p.id)) return ack(cb, { error: 'err.avatarTaken' });
    }
    if (data && data.name !== undefined) {
      const name = cleanName(data.name);
      if (!name) return ack(cb, { error: 'err.name' });
      p.name = name;
    }
    if (data && data.color !== undefined) {
      if (!COLOR_IDS.has(data.color)) return ack(cb, { error: 'err.colorInvalid' });
      if (colorTaken(data.color, p.id)) return ack(cb, { error: 'err.colorTaken' });
      p.color = data.color;
    }
    if (data && data.avatar !== undefined) p.avatar = data.avatar;
    ack(cb, { ok: true });
    broadcast();
  });

  socket.on('player:leave', (_d, cb) => {
    const p = currentPlayer();
    if (!p) return ack(cb, { ok: true });
    if (state.phase !== 'lobby') return ack(cb, { error: 'err.leaveRunning' });
    removePlayer(p.id);
    ack(cb, { ok: true });
    broadcast();
  });

  socket.on('player:life', (data, cb) => {
    const p = currentPlayer();
    const delta = Number(data && data.delta);
    if (!p || state.phase !== 'running' || ![-5, -1, 1, 5].includes(delta)) return ack(cb, { error: 'err.notPossible' });
    addLife(p, delta);
    ack(cb, { ok: true });
    broadcast();
  });

  socket.on('player:cmd', (data, cb) => {
    const p = currentPlayer();
    const delta = Number(data && data.delta);
    if (!p || state.phase !== 'running' || ![-1, 1].includes(delta)) return ack(cb, { error: 'err.notPossible' });
    changeCmd(p, data.fromId, delta, Number(data.slot) === 2 ? 2 : 1);
    ack(cb, { ok: true });
    broadcast();
  });

  socket.on('player:partner', (data, cb) => {
    const p = currentPlayer();
    if (!p) return ack(cb, { error: 'err.notJoined' });
    setPartner(p, data && data.on);
    ack(cb, { ok: true });
    broadcast();
  });

  socket.on('player:confirmOrder', (data, cb) => {
    const p = currentPlayer();
    const t = state.turn;
    if (!p || t.status !== 'confirm' || t.order[t.confirmed] !== p.id) return ack(cb, { error: 'err.notPossible' });
    if (data && data.ok) {
      t.confirmed += 1;
      if (t.confirmed >= t.order.length) startTurns();
    } else {
      const prev = t.confirmed > 0 ? findPlayer(t.order[t.confirmed - 1]) : null;
      t.status = 'seating';
      t.issue = { by: p.name, after: prev ? prev.name : null };
    }
    ack(cb, { ok: true });
    broadcast();
  });

  // Combat phase (active player, only with the turn timer): pauses the timer until it ends.
  socket.on('player:combat', (data, cb) => {
    const p = currentPlayer();
    const t = state.turn;
    if (!p || t.status !== 'running' || t.order[t.active] !== p.id) return ack(cb, { error: 'err.notYourTurn' });
    if (!(state.settings.turnTimer > 0)) return ack(cb, { error: 'err.noTimer' });
    setCombat(!!(data && data.on));
    ack(cb, { ok: true });
    broadcast();
  });

  socket.on('player:endTurn', (_d, cb) => {
    const p = currentPlayer();
    const t = state.turn;
    if (!p || t.status !== 'running' || t.order[t.active] !== p.id) return ack(cb, { error: 'err.notYourTurn' });
    stepTurn(1);
    ack(cb, { ok: true });
    broadcast();
  });

  // ---------- admin
  socket.on('admin:auth', (data, cb) => {
    const pin = data && data.pin;
    socket.data.isAdmin = false;
    if (pin === undefined || pin === null || pin === '') return ack(cb, { ok: false }); // log out
    const addr = socket.handshake.address;
    const wait = pinLockSeconds(addr);
    if (wait) return ack(cb, { ok: false, error: 'err.pinLocked', params: { s: wait } });
    const ok = typeof pin === 'string' && pin.length <= 64 && checkPin(pin);
    if (ok) pinFails.delete(addr);
    else pinFailed(addr);
    socket.data.isAdmin = ok;
    ack(cb, { ok });
  });

  // First start: no PIN yet. Only the server machine itself may set it.
  socket.on('admin:setupPin', (data, cb) => {
    if (!pinMissing()) return ack(cb, { error: 'err.pinExists' });
    if (!isLocalRequest(socket.handshake)) return ack(cb, { error: 'err.pinLocal' });
    const pin = String((data && data.pin) || '');
    if (pin.length < MIN_PIN) return ack(cb, { error: 'err.pinShort', params: { n: MIN_PIN } });
    if (pin.length > 64) return ack(cb, { error: 'err.pinLong' });
    try {
      savePin(pin);
    } catch (e) {
      return ack(cb, { error: 'err.pinSave' });
    }
    socket.data.isAdmin = true;
    ack(cb, { ok: true });
    broadcast();
  });

  // Change the PIN in the console: needs the current one (counted like a login attempt). Other
  // consoles that are logged in are logged out and have to use the new PIN.
  socket.on('admin:changePin', (data, cb) => {
    if (!socket.data.isAdmin) return ack(cb, { error: 'err.noAdmin' });
    if (ENV_PIN) return ack(cb, { error: 'err.pinEnv' });
    const addr = socket.handshake.address;
    const wait = pinLockSeconds(addr);
    if (wait) return ack(cb, { error: 'err.pinLocked', params: { s: wait } });
    const current = data && data.current;
    if (!(typeof current === 'string' && current.length <= 64 && checkPin(current))) {
      pinFailed(addr);
      return ack(cb, { error: 'err.pinCurrent' });
    }
    pinFails.delete(addr);
    const pin = String((data && data.pin) || '');
    if (pin.length < MIN_PIN) return ack(cb, { error: 'err.pinShort', params: { n: MIN_PIN } });
    if (pin.length > 64) return ack(cb, { error: 'err.pinLong' });
    try {
      savePin(pin);
    } catch (e) {
      return ack(cb, { error: 'err.pinSave' });
    }
    for (const s of io.of('/').sockets.values()) {
      if (s !== socket && s.data.isAdmin) {
        s.data.isAdmin = false;
        s.emit('admin:revoked');
      }
    }
    ack(cb, { ok: true });
  });

  const adminOn = (event, handler) => {
    socket.on(event, (data, cb) => {
      if (!socket.data.isAdmin) return ack(cb, { error: 'err.noAdmin' });
      if (pendingRestore && event !== 'admin:restore') return ack(cb, { error: 'err.restoreFirst' });
      const err = handler(data || {});
      ack(cb, err ? { error: err } : { ok: true });
      broadcast();
    });
  };

  // "View log" in the console: the end of the action log (admin only; it holds IP addresses).
  socket.on('admin:log', (_data, cb) => {
    if (!socket.data.isAdmin) return ack(cb, { error: 'err.noAdmin' });
    ack(cb, { ok: true, ...readLogTail() });
  });

  // After a restart: continue the saved session or start a new one (keeping the settings).
  adminOn('admin:restore', ({ restore }) => {
    if (!pendingRestore) return 'err.nothingToRestore';
    state = restore ? pendingRestore.state : newSession(pendingRestore.state);
    pendingRestore = null;
    logEvent(restore ? 'session restored' : 'new session started');
    sockets.clear();
    claims.clear();
    // Phones log in again: into their old seat, or onto the join screen of the new session.
    setImmediate(() => io.emit('resession'));
  });

  adminOn('admin:start', () => startGame());

  adminOn('admin:rerollStart', () => {
    if (state.phase !== 'running' || !state.players.length) return 'err.notRunning';
    state.startPlayerId = state.players[crypto.randomInt(state.players.length)].id;
    state.round += 1;
    initTurns();
  });

  adminOn('admin:restart', () => startGame()); // new round, same players

  adminOn('admin:toLobby', () => {
    state.phase = 'lobby';
    state.startPlayerId = null;
    state.turn = freshTurn();
    resetScores();
  });

  adminOn('admin:resetAll', () => {
    logEvent('new session started (reset)');
    const settings = state.settings;
    const round = state.round;
    const shape = state.table.shape;
    state = freshState();
    state.settings = settings;
    state.round = round;
    state.table.shape = shape;
    sockets.clear();
    claims.clear();
    io.emit('kicked');
  });

  // Not via adminOn: it answers with data and changes no shared state.
  socket.on('admin:claimCode', async (data, cb) => {
    if (!socket.data.isAdmin) return ack(cb, { error: 'err.noAdmin' });
    const p = findPlayer(data && data.id);
    if (!p) return ack(cb, { error: 'err.playerNotFound' });
    const url = `${joinUrl(socket.handshake.headers.host)}?claim=${createClaim(p.id)}`;
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    ack(cb, { ok: true, url, svg, minutes: CLAIM_TTL_MS / 60000 });
  });

  adminOn('admin:kick', ({ id }) => {
    if (!findPlayer(id)) return 'err.playerNotFound';
    removePlayer(id);
  });

  adminOn('admin:edit', ({ id, name, color, avatar }) => {
    const p = findPlayer(id);
    if (!p) return 'err.playerNotFound';
    if (avatar !== undefined) {
      if (!AVATAR_IDS.has(avatar)) return 'err.avatarInvalid';
      if (avatarTaken(avatar, id)) return 'err.avatarTaken';
      p.avatar = avatar;
    }
    if (name !== undefined) {
      const n = cleanName(name);
      if (!n) return 'err.nameInvalid';
      p.name = n;
    }
    if (color !== undefined) {
      if (!COLOR_IDS.has(color)) return 'err.colorInvalid';
      if (colorTaken(color, id)) return 'err.colorTaken';
      p.color = color;
    }
  });

  adminOn('admin:team', ({ id, team }) => {
    const p = findPlayer(id);
    if (!p) return 'err.playerNotFound';
    if (team === null || team === '' || team === 0 || team === '0') p.team = null;
    else {
      const t = clampInt(team, 1, MAX_TEAMS);
      if (t === null) return 'err.teamInvalid';
      p.team = t;
    }
    if (state.phase === 'running') syncSharedLife();
  });

  adminOn('admin:life', ({ id, delta, value }) => {
    const p = findPlayer(id);
    if (!p) return 'err.playerNotFound';
    if (value !== undefined) {
      const v = clampInt(value, -999, 9999);
      if (v === null) return 'err.valueInvalid';
      setLife(p, v);
    } else {
      const d = clampInt(delta, -100, 100);
      if (d === null) return 'err.valueInvalid';
      addLife(p, d);
    }
  });

  adminOn('admin:cmd', ({ id, fromId, delta, slot }) => {
    const p = findPlayer(id);
    const d = clampInt(delta, -100, 100);
    if (!p || d === null) return 'err.invalid';
    changeCmd(p, fromId, d, Number(slot) === 2 ? 2 : 1);
  });

  adminOn('admin:partner', ({ id, on }) => {
    const p = findPlayer(id);
    if (!p) return 'err.playerNotFound';
    setPartner(p, on);
  });

  // ---------- table & turns
  const seatAt = (i) => (Number.isInteger(i) ? state.table.seats[i] : undefined);

  adminOn('admin:seat', ({ seat, pid }) => {
    const seats = state.table.seats;
    const target = seatAt(seat);
    if (!target) return 'err.seatNotFound';
    if (pid) {
      if (!findPlayer(pid)) return 'err.playerNotFound';
      const from = seats.find((x) => x.pid === pid);
      if (from) from.pid = target.pid; // swap with whoever sat here
      target.pid = pid;
    } else {
      target.pid = null;
    }
    seatingChanged();
  });

  adminOn('admin:seatPos', ({ seat, x, y }) => {
    const target = seatAt(seat);
    const nx = Number(x), ny = Number(y);
    if (!target || !Number.isFinite(nx) || !Number.isFinite(ny)) return 'err.positionInvalid';
    target.x = Math.round(Math.min(0.97, Math.max(0.03, nx)) * 1000) / 1000;
    target.y = Math.round(Math.min(0.97, Math.max(0.03, ny)) * 1000) / 1000;
    seatingChanged();
  });

  adminOn('admin:table', ({ shape, action }) => {
    const seats = state.table.seats;
    if (shape !== undefined || action === 'relayout') {
      if (shape !== undefined) {
        if (!TABLE_SHAPES.includes(shape)) return 'err.shapeUnknown';
        state.table.shape = shape;
      }
      const order = VL.seatOrder(state.table).map((x) => x.pid);
      state.table.seats = VL.tableLayout(state.table.shape, seats.length).map((pos, i) => ({ ...pos, pid: order[i] }));
    } else if (action === 'autofill') {
      const seated = new Set(seats.map((x) => x.pid));
      const free = state.players.filter((p) => !seated.has(p.id));
      for (const seat of VL.seatOrder(state.table)) if (!seat.pid && free.length) seats[seat.index].pid = free.shift().id;
    } else if (action === 'clear') {
      seats.forEach((x) => { x.pid = null; });
    } else {
      return 'err.actionUnknown';
    }
    seatingChanged();
  });

  adminOn('admin:turn', ({ action }) => {
    const t = state.turn;
    if (state.phase !== 'running' || !VL.turnsOn(state)) return 'err.turnsOff';
    if (action === 'fixOrder') {
      if (!VL.seatingComplete(state)) return 'err.seatAllFirst';
      if (!state.startPlayerId) return 'err.drawFirst';
      // Once turns have been played, the order is re-confirmed starting with whoever is on turn
      // and play continues with them.
      const fromId = t.number > 0 && findPlayer(t.order[t.active]) ? t.order[t.active] : state.startPlayerId;
      beginConfirm(fromId);
    } else if (action === 'skipConfirm') {
      if (t.status !== 'confirm') return 'err.nothingToConfirm';
      startTurns();
    } else if (action === 'next' || action === 'prev') {
      if (t.status !== 'running') return 'err.turnsNotRunning';
      stepTurn(action === 'next' ? 1 : -1);
    } else if (action === 'restartTimer') {
      if (t.status !== 'running') return 'err.turnsNotRunning';
      restartClock(t);
    } else if (action === 'combat' || action === 'combatEnd') {
      if (t.status !== 'running') return 'err.turnsNotRunning';
      if (!(state.settings.turnTimer > 0)) return 'err.noTimer';
      setCombat(action === 'combat');
    } else {
      return 'err.actionUnknown';
    }
  });

  adminOn('admin:settings', ({ format, startingLife, sharedLife, cmdAffectsLife, autoStart, animations, turnTimer, language, mdnsName: name }) => {
    // Local name in the network: '' = off, null = back to the default (MDNS_NAME).
    if (name !== undefined) {
      const before = localName();
      if (name === null) delete state.settings.mdnsName;
      else {
        const n = mdnsName(name);
        if (n === null) return 'err.mdnsInvalid';
        state.settings.mdnsName = n;
      }
      if (localName() !== before) restartMdns();
    }
    if (language !== undefined) {
      if (!I18N.ids.includes(language)) return 'err.languageUnknown';
      state.settings.language = language;
    }
    if (turnTimer !== undefined) {
      const wasOn = VL.turnsOn(state);
      if (turnTimer === null || turnTimer === '') state.settings.turnTimer = null;
      else {
        const v = clampInt(turnTimer, 0, 3600);
        if (v === null) return 'err.timerInvalid';
        state.settings.turnTimer = v;
      }
      if (wasOn !== VL.turnsOn(state)) initTurns();
      if (!(state.settings.turnTimer > 0)) setCombat(false); // no timer, nothing to pause
    }
    if (format !== undefined) {
      const f = formatById(format);
      if (!f) return 'err.formatUnknown';
      state.settings.format = f.id;
      if (f.life) state.settings.sharedLife = !!f.shared; // a preset decides; a custom life keeps the mode
      if (f.life) {
        state.settings.startingLife = f.life;
        if (state.phase === 'lobby') resetScores();
      }
    }
    if (startingLife !== undefined) {
      const v = clampInt(startingLife, 1, 999);
      if (v === null) return 'err.lifeInvalid';
      state.settings.startingLife = v;
      // A life total that doesn't fit the chosen format makes it a custom setting.
      const f = formatById(state.settings.format);
      if (!f || f.life !== v) state.settings.format = 'custom';
      if (state.phase === 'lobby') resetScores();
    }
    if (sharedLife !== undefined) {
      state.settings.sharedLife = !!sharedLife;
      // Switching the mode by hand: a preset that no longer fits becomes a custom setting.
      const f = formatById(state.settings.format);
      if (f && f.life && !!f.shared !== state.settings.sharedLife) state.settings.format = 'custom';
    }
    if (state.phase === 'running' && (sharedLife !== undefined || format !== undefined)) syncSharedLife();
    if (cmdAffectsLife !== undefined) state.settings.cmdAffectsLife = !!cmdAffectsLife;
    if (autoStart !== undefined) state.settings.autoStart = !!autoStart;
    if (animations !== undefined) state.settings.animations = !!animations;
  });

  socket.on('disconnect', () => {
    if (sockets.delete(socket.id) || socket.data.isDisplay) broadcast();
  });
});

function removePlayer(id) {
  for (const [code, c] of claims) if (c.playerId === id) claims.delete(code);
  state.players = state.players.filter((p) => p.id !== id);
  for (const p of state.players) { delete p.cmd[id]; delete p.cmd[`${id}:2`]; }
  if (state.startPlayerId === id) state.startPlayerId = null;
  syncSeats();
  const t = state.turn;
  const k = t.order.indexOf(id);
  if (k >= 0) {
    if (t.status === 'running') {
      const wasActive = k === t.active;
      t.order.splice(k, 1);
      if (k < t.active) t.active -= 1;
      if (t.active >= t.order.length) t.active = 0;
      if (wasActive) restartClock(t);
      if (!t.order.length) state.turn = freshTurn();
    } else if (t.status === 'confirm') {
      t.status = 'seating';
    }
  }
  for (const [sid, pid] of sockets) {
    if (pid === id) {
      sockets.delete(sid);
      io.to(sid).emit('kicked');
    }
  }
}

// Opens a URL in the default browser. Failures (e.g. no desktop on a headless server) are ignored.
function openBrowser(url) {
  let cmd, args;
  if (process.platform === 'darwin') { cmd = 'open'; args = [url]; }
  else if (process.platform === 'win32') { cmd = 'cmd'; args = ['/c', 'start', '""', url]; }
  else {
    if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false; // no desktop
    cmd = 'xdg-open'; args = [url];
  }
  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

server.listen(PORT, () => {
  logEvent(pendingRestore ? 'started, saved session waits for the game master' : 'started, new session');
  if (pendingRestore) {
    const r = pendingRestore.state;
    console.log(`Saved session found (${r.players.length} player${r.players.length === 1 ? '' : 's'}, ${r.phase === 'running' ? 'game in progress' : 'lobby'}).`);
    console.log('  → Choose in the game master console: restore it or start a new session.');
  }
  const base = PUBLIC_URL ? PUBLIC_URL.replace(/\/+$/, '') : `http://${IN_CONTAINER ? '<server address>' : lanAddress()}:${PORT}`;
  console.log('VibeLife is running.');
  console.log(`  Game master (laptop):  ${IN_CONTAINER ? base : `http://localhost:${PORT}`}/admin`);
  console.log(`  Dashboard (display):   ${base}/dash`);
  console.log(`  All on one device:     ${base}/`);
  console.log(`  Players:               ${base}/play`);
  if (ENV_PIN) console.log('  Admin PIN:             from the environment variable ADMIN_PIN');
  else if (pinRecord) console.log(`  Admin PIN:             set (forgot it? delete ${PIN_FILE} and restart)`);
  else if (IN_CONTAINER) console.log('  Admin PIN:             none – set the environment variable ADMIN_PIN (it cannot be set in the console here)');
  else console.log('  Admin PIN:             none yet – set it when you first open the game master console on this computer');
  restartMdns();
  if (OPEN_BROWSER && openBrowser(`http://localhost:${PORT}/admin`)) {
    console.log('  Opening the game master console in the browser (turn off with OPEN_BROWSER=0).');
  }
});

// Stopped as a service (docker stop, systemd, Ctrl+C): write the state, then exit. Not when the
// desktop app loads this file; it saves on quit itself.
if (require.main === module) {
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => {
      flushSave();
      console.log('VibeLife stopped.');
      mdnsGoodbye(() => process.exit(0));
    });
  }
}

module.exports = { flushSave, mdnsGoodbye };
