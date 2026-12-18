// Game rules on store.state: turns, life totals (Two-Headed Giant: a team shares one life total),
// commander damage, starting and leaving.
'use strict';

const crypto = require('crypto');
const VL = require('../public/common.js');
const { store, freshTurn, findPlayer, syncSeats } = require('./state');

// ---------------------------------------------------------------- turns

// After the start player is known: ask the players to confirm the order, or wait for the game master to seat everybody.
function initTurns() {
  const state = store.state;
  state.turn = freshTurn();
  if (state.phase !== 'running' || !VL.turnsOn(state)) return;
  if (!state.startPlayerId) return; // turns begin once the starting player is drawn
  if (VL.seatingComplete(state)) beginConfirm(state.startPlayerId);
  else state.turn.status = 'seating';
}

// Fix the order clockwise from startId and let the players confirm it, starting with startId.
function beginConfirm(startId) {
  const t = store.state.turn;
  t.order = VL.orderFrom(store.state, startId);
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
  const t = store.state.turn;
  const now = Date.now();
  if (on && !t.combatAt) t.combatAt = now;
  if (!on && t.combatAt) {
    t.startedAt += now - t.combatAt;
    t.combatAt = 0;
  }
}

function startTurns() {
  const t = store.state.turn;
  t.status = 'running';
  t.active = 0;
  restartClock(t);
  t.number = t.number || 1;
}

// Pass the turn to the next (or previous) player who is still in the game.
function stepTurn(dir) {
  const t = store.state.turn;
  const n = t.order.length;
  if (t.status !== 'running' || !n) return;
  let i = t.active;
  for (let k = 0; k < n; k++) {
    i = (i + dir + n) % n;
    const p = findPlayer(t.order[i]);
    if (p && !VL.isDead(p, store.state)) break;
  }
  if (dir > 0 && i <= t.active) t.number += 1;
  if (dir < 0 && i >= t.active) t.number = Math.max(1, t.number - 1);
  t.active = i;
  restartClock(t);
}

// The seating changed: an order that is being confirmed has to be confirmed again.
function seatingChanged() {
  const t = store.state.turn;
  if (t.status === 'confirm') beginConfirm(t.order[0]);
}

// ---------------------------------------------------------------- life
// The players whose life changes together with p's: the whole team in Two-Headed Giant, else p alone.
function lifeGroup(p) {
  const state = store.state;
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
  if (!store.state.settings.sharedLife) return;
  for (const p of store.state.players) {
    const group = lifeGroup(p);
    const v = Math.min(...group.map((q) => q.life));
    for (const q of group) q.life = v;
  }
}

function resetScores() {
  const state = store.state;
  for (const p of state.players) {
    p.life = state.settings.startingLife;
    p.cmd = {};
    p.poison = 0;
    p.tax = [0, 0];
    for (const c of p.counters) c.value = 0; // own counters stay for the next game
  }
}

// ---------------------------------------------------------------- poison, commander tax, own counters

const MAX_COUNTERS = 3;
const MAX_COUNTER_NAME = 16;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function changePoison(p, delta) {
  p.poison = clamp(p.poison + delta, 0, 99);
}

// Commander tax of the player's own commander (slot 2 only with two commanders). It never changes life.
function changeTax(p, slot, delta) {
  if (slot === 2 && !p.partner) return;
  const i = slot === 2 ? 1 : 0;
  p.tax[i] = clamp(p.tax[i] + delta, 0, 98);
}

// Returns an error key, or null when the counter was added.
function addCounter(p, name) {
  if (typeof name !== 'string') return 'err.counterName';
  const n = name.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  if (!n || Array.from(n).length > MAX_COUNTER_NAME) return 'err.counterName';
  if (p.counters.length >= MAX_COUNTERS) return 'err.counterMax';
  p.counters.push({ id: crypto.randomBytes(4).toString('hex'), name: n, value: 0 });
  return null;
}

function changeCounter(p, counterId, delta) {
  const c = p.counters.find((x) => x.id === counterId);
  if (c) c.value = clamp(c.value + delta, 0, 999);
}

function removeCounter(p, counterId) {
  p.counters = p.counters.filter((x) => x.id !== counterId);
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
  if (store.state.settings.cmdAffectsLife) addLife(target, -(after - before));
}

// Switch between one and two commanders. Switching back to one drops the damage counted for the
// second commander, as if it had been counted down (life comes back when it was subtracted).
function setPartner(p, on) {
  p.partner = !!on;
  if (p.partner) return;
  p.tax[1] = 0;
  for (const q of store.state.players) {
    const v = q.cmd[`${p.id}:2`];
    if (!v) continue;
    delete q.cmd[`${p.id}:2`];
    if (store.state.settings.cmdAffectsLife) addLife(q, v);
  }
}

// ---------------------------------------------------------------- game flow

// Draws a start player at random.
function drawStartPlayer() {
  const players = store.state.players;
  return players[crypto.randomInt(players.length)].id;
}

const MARKERS = ['monarch', 'initiative'];

// Gives a marker to a player, or to nobody (pid null).
function setMarker(kind, pid) {
  store.state.markers[kind] = pid;
}

function clearMarkers() {
  for (const kind of MARKERS) setMarker(kind, null);
}

function startGame() {
  const state = store.state;
  if (state.players.length === 0) return 'err.noPlayers';
  resetScores();
  clearMarkers();
  // Without the automatic draw the game master draws (or the table decides) later.
  state.startPlayerId = state.settings.autoStart ? drawStartPlayer() : null;
  state.phase = 'running';
  state.round += 1;
  initTurns();
  return null;
}

// Removes a player from the game: commander damage, seat and place in the turn order go with them.
function removePlayer(id) {
  const state = store.state;
  state.players = state.players.filter((p) => p.id !== id);
  for (const p of state.players) { delete p.cmd[id]; delete p.cmd[`${id}:2`]; }
  if (state.startPlayerId === id) state.startPlayerId = null;
  for (const kind of MARKERS) if (state.markers[kind] === id) setMarker(kind, null);
  syncSeats();
  const t = state.turn;
  const k = t.order.indexOf(id);
  if (k < 0) return;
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

module.exports = {
  initTurns, beginConfirm, restartClock, setCombat, startTurns, stepTurn, seatingChanged,
  addLife, setLife, syncSharedLife, resetScores, changeCmd, setPartner,
  changePoison, changeTax, addCounter, changeCounter, removeCounter,
  drawStartPlayer, startGame, removePlayer, MARKERS, setMarker, clearMarkers,
};
