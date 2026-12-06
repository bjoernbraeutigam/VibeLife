'use strict';

const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const QRCode = require('qrcode');

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PIN = String(process.env.ADMIN_PIN || '1234');
const PUBLIC_URL = process.env.PUBLIC_URL || '';
const STATE_FILE = process.env.STATE_FILE || path.join(__dirname, 'data', 'state.json');

const MAX_PLAYERS = 8;
const MAX_TEAMS = 4;
const MAX_NAME = 28;
const PALETTE = [
  { id: 'red', name: 'Rot', hex: '#e53935' },
  { id: 'pink', name: 'Pink', hex: '#d81b60' },
  { id: 'purple', name: 'Lila', hex: '#8e24aa' },
  { id: 'violet', name: 'Violett', hex: '#5e35b1' },
  { id: 'indigo', name: 'Indigo', hex: '#3949ab' },
  { id: 'blue', name: 'Blau', hex: '#1e88e5' },
  { id: 'sky', name: 'Hellblau', hex: '#29b6f6' },
  { id: 'cyan', name: 'Cyan', hex: '#00bcd4' },
  { id: 'teal', name: 'Türkis', hex: '#00897b' },
  { id: 'green', name: 'Grün', hex: '#43a047' },
  { id: 'lightgreen', name: 'Hellgrün', hex: '#8bc34a' },
  { id: 'lime', name: 'Limette', hex: '#cddc39' },
  { id: 'yellow', name: 'Gelb', hex: '#fdd835' },
  { id: 'orange', name: 'Orange', hex: '#fb8c00' },
  { id: 'brown', name: 'Braun', hex: '#795548' },
  { id: 'grey', name: 'Grau', hex: '#9e9e9e' },
];
const COLOR_IDS = new Set(PALETTE.map((c) => c.id));

// ---------------------------------------------------------------- state

function freshState() {
  return {
    phase: 'lobby', // 'lobby' | 'running'
    settings: { startingLife: 40, cmdAffectsLife: true, bloodFx: true },
    players: [], // { id, token, name, color, team (1..MAX_TEAMS or null), life, cmd: { [fromId]: n } }
    startPlayerId: null,
    round: 0, // increments on every start, lets displays play the draw animation once
  };
}

let state = loadState();

function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const base = freshState();
    return { ...base, ...s, settings: { ...base.settings, ...(s.settings || {}) } };
  } catch {
    return freshState();
  }
}

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdir(path.dirname(STATE_FILE), { recursive: true }, () => {
      fs.writeFile(STATE_FILE, JSON.stringify(state), () => {});
    });
  }, 300);
}

function publicState() {
  return {
    phase: state.phase,
    settings: state.settings,
    startPlayerId: state.startPlayerId,
    round: state.round,
    maxPlayers: MAX_PLAYERS,
    maxTeams: MAX_TEAMS,
    maxName: MAX_NAME,
    palette: PALETTE,
    displays: displayCount(),
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      team: p.team || null,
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
  const n = name.replace(/\s+/g, ' ').trim();
  if (!n) return null;
  return Array.from(n).slice(0, MAX_NAME).join('');
}

function colorTaken(color, exceptId) {
  return state.players.some((p) => p.color === color && p.id !== exceptId);
}

function clampInt(n, min, max) {
  n = Math.round(Number(n));
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function resetScores() {
  for (const p of state.players) {
    p.life = state.settings.startingLife;
    p.cmd = {};
  }
}

function startGame() {
  if (state.players.length === 0) return 'Keine Spieler angemeldet.';
  resetScores();
  const pick = state.players[crypto.randomInt(state.players.length)];
  state.startPlayerId = pick.id;
  state.phase = 'running';
  state.round += 1;
  return null;
}

function changeCmd(target, fromId, delta) {
  if (!findPlayer(fromId) || fromId === target.id) return;
  const before = target.cmd[fromId] || 0;
  const after = Math.max(0, Math.min(999, before + delta));
  if (after === before) return;
  if (after === 0) delete target.cmd[fromId];
  else target.cmd[fromId] = after;
  if (state.settings.cmdAffectsLife) target.life -= after - before;
}

// ---------------------------------------------------------------- server

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));
app.get('/play', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'play.html')));
// Same page, different mode: /dash = dashboard (display only, e.g. on the TV), /admin = game master console (laptop).
app.get('/tv', (_req, res) => res.redirect(301, '/dash')); // old address
app.get(['/dash', '/admin'], (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

function lanAddress() {
  const candidates = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) candidates.push({ name, address: a.address });
    }
  }
  // Prefer typical home-network ranges over docker/VPN interfaces.
  const score = (c) =>
    (/^192\.168\./.test(c.address) ? 3 : /^10\./.test(c.address) ? 2 : /^172\./.test(c.address) ? 1 : 0) -
    (/docker|veth|br-|vmnet|vbox|tun|tap/i.test(c.name) ? 5 : 0);
  candidates.sort((a, b) => score(b) - score(a));
  return candidates[0] ? candidates[0].address : 'localhost';
}

// Address other devices (phones, dashboard) can reach this server at.
function baseUrl(hostHeader) {
  if (PUBLIC_URL) return PUBLIC_URL.replace(/\/+$/, '');
  const host = (hostHeader || '').split(':')[0];
  // If the display was opened via localhost, phones can't use that — use the LAN IP instead.
  const useHost = !host || host === 'localhost' || host === '127.0.0.1' || host === '::1' ? lanAddress() : host;
  const port = (hostHeader || '').split(':')[1] || PORT;
  const portPart = String(port) === '80' ? '' : ':' + port;
  return `http://${useHost}${portPart}`;
}

function joinUrl(hostHeader) {
  return baseUrl(hostHeader) + '/play';
}

app.get('/api/join-info', async (req, res) => {
  const url = joinUrl(req.headers.host);
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  res.json({ url, svg, dashUrl: baseUrl(req.headers.host) + '/dash' });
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
  scheduleSave();
}

io.on('connection', (socket) => {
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
    if (!p) return ack(cb, { error: 'Der Code ist ungültig oder abgelaufen. Bitte den Spielleiter um einen neuen.' });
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
    if (state.phase !== 'lobby') return ack(cb, { error: 'Das Spiel läuft bereits. Der Spielleiter muss erst zurück in die Lobby.' });
    if (state.players.length >= MAX_PLAYERS) return ack(cb, { error: `Maximal ${MAX_PLAYERS} Spieler.` });
    const name = cleanName(data && data.name);
    if (!name) return ack(cb, { error: 'Bitte einen Namen eingeben.' });
    const color = data && data.color;
    if (!COLOR_IDS.has(color)) return ack(cb, { error: 'Bitte eine Farbe wählen.' });
    if (colorTaken(color)) return ack(cb, { error: 'Diese Farbe ist schon vergeben.' });
    const p = {
      id: crypto.randomUUID().slice(0, 8),
      token: crypto.randomUUID(),
      name,
      color,
      team: null,
      life: state.settings.startingLife,
      cmd: {},
    };
    state.players.push(p);
    sockets.set(socket.id, p.id);
    ack(cb, { ok: true, id: p.id, token: p.token });
    broadcast();
  });

  socket.on('player:update', (data, cb) => {
    const p = currentPlayer();
    if (!p) return ack(cb, { error: 'Nicht angemeldet.' });
    if (data && data.name !== undefined) {
      const name = cleanName(data.name);
      if (!name) return ack(cb, { error: 'Bitte einen Namen eingeben.' });
      p.name = name;
    }
    if (data && data.color !== undefined) {
      if (!COLOR_IDS.has(data.color)) return ack(cb, { error: 'Ungültige Farbe.' });
      if (colorTaken(data.color, p.id)) return ack(cb, { error: 'Diese Farbe ist schon vergeben.' });
      p.color = data.color;
    }
    ack(cb, { ok: true });
    broadcast();
  });

  socket.on('player:leave', (_d, cb) => {
    const p = currentPlayer();
    if (!p) return ack(cb, { ok: true });
    if (state.phase !== 'lobby') return ack(cb, { error: 'Während des Spiels kann man nicht austreten.' });
    removePlayer(p.id);
    ack(cb, { ok: true });
    broadcast();
  });

  socket.on('player:life', (data, cb) => {
    const p = currentPlayer();
    const delta = Number(data && data.delta);
    if (!p || state.phase !== 'running' || ![-5, -1, 1, 5].includes(delta)) return ack(cb, { error: 'Nicht möglich.' });
    p.life += delta;
    ack(cb, { ok: true });
    broadcast();
  });

  socket.on('player:cmd', (data, cb) => {
    const p = currentPlayer();
    const delta = Number(data && data.delta);
    if (!p || state.phase !== 'running' || ![-1, 1].includes(delta)) return ack(cb, { error: 'Nicht möglich.' });
    changeCmd(p, data.fromId, delta);
    ack(cb, { ok: true });
    broadcast();
  });

  // ---------- admin
  socket.on('admin:auth', (data, cb) => {
    const ok = data && String(data.pin) === ADMIN_PIN;
    socket.data.isAdmin = ok;
    ack(cb, { ok });
  });

  const adminOn = (event, handler) => {
    socket.on(event, (data, cb) => {
      if (!socket.data.isAdmin) return ack(cb, { error: 'Kein Adminzugang.' });
      const err = handler(data || {});
      ack(cb, err ? { error: err } : { ok: true });
      broadcast();
    });
  };

  adminOn('admin:start', () => startGame());

  adminOn('admin:rerollStart', () => {
    if (state.phase !== 'running' || !state.players.length) return 'Spiel läuft nicht.';
    state.startPlayerId = state.players[crypto.randomInt(state.players.length)].id;
    state.round += 1;
  });

  adminOn('admin:restart', () => startGame()); // new round, same players

  adminOn('admin:toLobby', () => {
    state.phase = 'lobby';
    state.startPlayerId = null;
    resetScores();
  });

  adminOn('admin:resetAll', () => {
    const settings = state.settings;
    const round = state.round;
    state = freshState();
    state.settings = settings;
    state.round = round;
    sockets.clear();
    claims.clear();
    io.emit('kicked');
  });

  // Not via adminOn: it answers with data and changes no shared state.
  socket.on('admin:claimCode', async (data, cb) => {
    if (!socket.data.isAdmin) return ack(cb, { error: 'Kein Adminzugang.' });
    const p = findPlayer(data && data.id);
    if (!p) return ack(cb, { error: 'Spieler nicht gefunden.' });
    const url = `${joinUrl(socket.handshake.headers.host)}?claim=${createClaim(p.id)}`;
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    ack(cb, { ok: true, url, svg, minutes: CLAIM_TTL_MS / 60000 });
  });

  adminOn('admin:kick', ({ id }) => {
    if (!findPlayer(id)) return 'Spieler nicht gefunden.';
    removePlayer(id);
  });

  adminOn('admin:edit', ({ id, name, color }) => {
    const p = findPlayer(id);
    if (!p) return 'Spieler nicht gefunden.';
    if (name !== undefined) {
      const n = cleanName(name);
      if (!n) return 'Ungültiger Name.';
      p.name = n;
    }
    if (color !== undefined) {
      if (!COLOR_IDS.has(color)) return 'Ungültige Farbe.';
      if (colorTaken(color, id)) return 'Farbe schon vergeben.';
      p.color = color;
    }
  });

  adminOn('admin:team', ({ id, team }) => {
    const p = findPlayer(id);
    if (!p) return 'Spieler nicht gefunden.';
    if (team === null || team === '' || team === 0 || team === '0') p.team = null;
    else {
      const t = clampInt(team, 1, MAX_TEAMS);
      if (t === null) return 'Ungültiges Team.';
      p.team = t;
    }
  });

  adminOn('admin:life', ({ id, delta, value }) => {
    const p = findPlayer(id);
    if (!p) return 'Spieler nicht gefunden.';
    if (value !== undefined) {
      const v = clampInt(value, -999, 9999);
      if (v === null) return 'Ungültiger Wert.';
      p.life = v;
    } else {
      const d = clampInt(delta, -100, 100);
      if (d === null) return 'Ungültiger Wert.';
      p.life += d;
    }
  });

  adminOn('admin:cmd', ({ id, fromId, delta }) => {
    const p = findPlayer(id);
    const d = clampInt(delta, -100, 100);
    if (!p || d === null) return 'Ungültig.';
    changeCmd(p, fromId, d);
  });

  adminOn('admin:settings', ({ startingLife, cmdAffectsLife, bloodFx }) => {
    if (startingLife !== undefined) {
      const v = clampInt(startingLife, 1, 999);
      if (v === null) return 'Ungültige Startlebenspunkte.';
      state.settings.startingLife = v;
      if (state.phase === 'lobby') resetScores();
    }
    if (cmdAffectsLife !== undefined) state.settings.cmdAffectsLife = !!cmdAffectsLife;
    if (bloodFx !== undefined) state.settings.bloodFx = !!bloodFx;
  });

  socket.on('disconnect', () => {
    if (sockets.delete(socket.id) || socket.data.isDisplay) broadcast();
  });
});

function removePlayer(id) {
  for (const [code, c] of claims) if (c.playerId === id) claims.delete(code);
  state.players = state.players.filter((p) => p.id !== id);
  for (const p of state.players) delete p.cmd[id];
  if (state.startPlayerId === id) state.startPlayerId = null;
  for (const [sid, pid] of sockets) {
    if (pid === id) {
      sockets.delete(sid);
      io.to(sid).emit('kicked');
    }
  }
}

server.listen(PORT, () => {
  const base = PUBLIC_URL ? PUBLIC_URL.replace(/\/+$/, '') : `http://${lanAddress()}:${PORT}`;
  console.log(`VibeLife läuft.`);
  console.log(`  Spielleiter (Laptop):  http://localhost:${PORT}/admin`);
  console.log(`  Dashboard (Anzeige):   ${base}/dash`);
  console.log(`  Alles auf einem Gerät: ${base}/`);
  console.log(`  Spieler:               ${base}/play`);
  console.log(`  Admin-PIN:     ${ADMIN_PIN}${process.env.ADMIN_PIN ? '' : '  (Standard – mit ADMIN_PIN=... ändern)'}`);
});
