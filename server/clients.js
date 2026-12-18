// Who is connected: sockets of players, and one-time codes that move a player to a new device.
'use strict';

const crypto = require('crypto');

// socketId -> playerId, to know who is online
const sockets = new Map();
function connectedCount(playerId) {
  let n = 0;
  for (const pid of sockets.values()) if (pid === playerId) n++;
  return n;
}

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
// Takes a code (it works once): the player id, or null if it is unknown or expired.
function redeemClaim(code) {
  const claim = claims.get(code);
  claims.delete(code);
  return claim && claim.expires > Date.now() ? claim.playerId : null;
}
function dropClaims(playerId) {
  for (const [code, c] of claims) if (c.playerId === playerId) claims.delete(code);
}

module.exports = { sockets, connectedCount, CLAIM_TTL_MS, claims, createClaim, redeemClaim, dropClaims };
