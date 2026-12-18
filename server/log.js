// Action log: one line per action: time, IP address, who (player/admin/dashboard), event, data,
// result. Secrets (PIN, tokens, claim codes) are never written. Files rotate at LOG_MAX_BYTES; the
// oldest of LOG_FILES is deleted.
'use strict';

const fs = require('fs');
const path = require('path');
const { LOG_DIR, LOG_MAX_BYTES, LOG_FILES, VERSION } = require('./config');
const { findPlayer } = require('./state');
const { sockets } = require('./clients');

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

module.exports = { writeLog, logEvent, readLogTail, clientIp, who, logData, logResult, logAction };
