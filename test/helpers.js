// Test helpers: start a real server in a temp folder and talk to it like a phone or console would.
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { io } = require('socket.io-client');
const AVATARS = require('../public/avatars.js');

// VIBELIFE_ROOT runs the tests against another copy of the app (e.g. the pruned one, runtime.test.js).
const ROOT = process.env.VIBELIFE_ROOT || path.join(__dirname, '..');
const PIN = '4711';

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// Starts server.js with its own state folder. env overrides the defaults (ADMIN_PIN: '' = no PIN).
// dir: reuse a state folder (to test a restart).
async function startServer({ env = {}, dir } = {}) {
  const port = await freePort();
  dir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'vibelife-test-'));
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      STATE_FILE: path.join(dir, 'state.json'),
      ADMIN_PIN: PIN,
      OPEN_BROWSER: '0',
      PUBLIC_URL: '',
      MDNS_NAME: '0', // no local name (test/mdns.test.js turns it on)
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start:\n' + log)), 10000);
    child.stdout.on('data', () => {
      if (log.includes('VibeLife is running')) { clearTimeout(timer); resolve(); }
    });
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`server exited (${code}):\n${log}`)); });
  });
  const url = `http://localhost:${port}`;
  const clients = [];
  return {
    url,
    port,
    dir,
    log: () => log,
    // Socket.IO client like a browser on this machine. opts are passed to io() (e.g. extraHeaders).
    async connect(opts = {}) {
      const s = io(url, { transports: ['websocket'], forceNew: true, reconnection: false, ...opts });
      clients.push(s);
      s.last = null;
      s.on('state', (st) => { s.last = st; });
      await new Promise((resolve, reject) => {
        s.once('connect', resolve);
        s.once('connect_error', reject);
      });
      await waitFor(() => s.last);
      return s;
    },
    // Stops the server; waits until the state was written (SIGTERM may not flush, so give it time).
    async stop() {
      for (const s of clients) s.close();
      if (child.exitCode !== null) return;
      await new Promise((r) => setTimeout(r, 400)); // pending save (300 ms debounce)
      child.kill('SIGTERM');
      await new Promise((r) => child.once('exit', r));
    },
  };
}

// Emits an event and resolves with the server's answer. Stays below the server's limit of
// 20 events per second and connection (more would be dropped without an answer).
async function call(socket, event, data) {
  const t = (socket._sent = (socket._sent || []).filter((x) => Date.now() - x < 1100));
  if (t.length >= 15) await new Promise((r) => setTimeout(r, 1100 - (Date.now() - t[0])));
  socket._sent.push(Date.now());
  return socket.timeout(3000).emitWithAck(event, data);
}

async function waitFor(fn, ms = 3000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('waitFor timed out: ' + fn);
    await new Promise((r) => setTimeout(r, 20));
  }
}

// Waits for the next state broadcast that satisfies pred.
function nextState(socket, pred = () => true) {
  return waitFor(() => socket.last && pred(socket.last) && socket.last);
}

async function admin(srv) {
  const s = await srv.connect();
  const r = await call(s, 'admin:auth', { pin: PIN });
  if (!r.ok) throw new Error('admin login failed: ' + JSON.stringify(r));
  return s;
}

const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'teal', 'grey', 'pink'];

// Joins n players; returns [{ socket, id, token }].
async function joinPlayers(srv, n, avatars = AVATARS.ids) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = await srv.connect();
    const r = await call(s, 'player:join', { name: `P${i + 1}`, color: COLORS[i], avatar: avatars[i] });
    if (!r.ok) throw new Error('join failed: ' + JSON.stringify(r));
    out.push({ socket: s, id: r.id, token: r.token });
  }
  return out;
}

module.exports = { startServer, call, waitFor, nextState, admin, joinPlayers, PIN, COLORS, AVATARS, freePort };
