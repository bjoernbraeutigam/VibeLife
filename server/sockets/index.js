// Socket.IO: every page keeps one connection. Players send 'player:*' events, the dashboard
// 'display:hello', the console 'admin:*' (after the PIN login). Every event is written to the
// action log; after a change the new state goes to everybody (broadcast).
'use strict';

const { Server } = require('socket.io');
const { VERSION } = require('../config');
const { store, findPlayer } = require('../state');
const game = require('../game');
const { sockets, dropClaims } = require('../clients');
const { hostAllowed, refuseHost, sameOrigin } = require('../network');
const { writeLog, clientIp, who, logData, logResult, logAction } = require('../log');
const { attach, publicState, broadcast } = require('../broadcast');

// Events per socket and second; more is dropped (a phone sends a few per second at most).
const EVENTS_PER_SECOND = 20;

const handlers = [require('./player'), require('./admin'), require('./table')];

function createIo(httpServer) {
  const io = new Server(httpServer, {
    maxHttpBufferSize: 64 * 1024, // the largest message is a few hundred bytes
    allowRequest: (req, cb) => {
      if (!hostAllowed(req.headers.host)) {
        refuseHost(req.headers.host);
        return cb(null, false);
      }
      cb(null, sameOrigin(req));
    },
  });
  attach(io);

  // Removes a player from the game; their devices are told and go back to the join screen.
  function removePlayer(id) {
    dropClaims(id);
    game.removePlayer(id);
    for (const [sid, pid] of sockets) {
      if (pid === id) {
        sockets.delete(sid);
        io.to(sid).emit('kicked');
      }
    }
  }

  io.on('connection', (socket) => {
    const on = logged(socket);
    rateLimit(socket);
    // The page reports the version of the files it loaded, so old cached pages show up in the log.
    const auth = socket.handshake.auth || {};
    // Empty on a browser's first visit: its files are then fresh from this server.
    const v = typeof auth.v === 'string' ? auth.v.slice(0, 20) : '';
    const client = v ? `client v${v}` : 'client first visit';
    writeLog(`${new Date().toISOString()} ${clientIp(socket)} connected (${client}, server v${VERSION}; ${String(socket.handshake.headers['user-agent'] || '').slice(0, 100)})`);

    socket.emit('state', publicState());

    const ack = (cb, payload) => typeof cb === 'function' && cb(payload);
    // Console actions: only after the PIN login, and nothing but the restore decision while a
    // saved session waits. The handler returns an error key or nothing; everybody gets the new state.
    const adminOn = (event, handler) => {
      on(event, (data, cb) => {
        if (!socket.data.isAdmin) return ack(cb, { error: 'err.noAdmin' });
        if (store.pendingRestore && event !== 'admin:restore') return ack(cb, { error: 'err.restoreFirst' });
        const err = handler(data || {});
        ack(cb, err ? { error: err } : { ok: true });
        broadcast();
      });
    };
    const ctx = {
      io, socket, on, ack, adminOn, removePlayer,
      currentPlayer: () => findPlayer(sockets.get(socket.id)),
    };
    for (const h of handlers) h(ctx);

    on('disconnect', () => {
      if (sockets.delete(socket.id) || socket.data.isDisplay) broadcast();
    });
  });
  return io;
}

// socket.on for the handlers: a faulty or hostile message must not stop the server: errors in
// handlers are logged and answered with a generic error, so the sender doesn't wait for an answer
// that never comes. Every event is written to the action log once it is answered (or right away,
// if it has no answer).
function logged(socket) {
  const on = socket.on.bind(socket);
  return (event, handler) =>
    on(event, (...args) => {
      const raw = args[args.length - 1];
      const data = args.length > 1 || typeof raw !== 'function' ? args[0] : undefined;
      // Who sent it: as before the event (leave, log out), or as after it for a guest (join, log in).
      const before = who(socket);
      const text = event === 'disconnect' ? ` disconnected (${data})` : ` ${event}${logData(data)}`; // names before a kick
      let done = false;
      const log = (r) => {
        if (done) return;
        done = true;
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
}

function rateLimit(socket) {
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
}

module.exports = { createIo };
