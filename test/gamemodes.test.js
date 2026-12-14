// Game modes come from JSON files in gamemodes/ (or GAMEMODES_DIR); invalid files are skipped.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, admin, call, nextState } = require('./helpers');

test('the bundled game modes are offered in their order, custom last', async () => {
  const srv = await startServer();
  try {
    const gm = await admin(srv);
    const st = await nextState(gm, (s) => Array.isArray(s.formats));
    assert.deepEqual(st.formats.map((f) => f.id), ['commander', 'paupercmd', 'brawl', 'life20', 'thg', 'thgcmd', 'custom']);
    const thg = st.formats.find((f) => f.id === 'thg');
    assert.equal(thg.life, 30);
    assert.equal(thg.shared, true);
  } finally {
    await srv.stop();
  }
});

test('GAMEMODES_DIR: own modes, invalid files are skipped with a warning', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibelife-modes-'));
  const write = (f, v) => fs.writeFileSync(path.join(dir, f), typeof v === 'string' ? v : JSON.stringify(v));
  write('archenemy.json', { name: 'Archenemy', life: 40, order: 2 });
  write('planechase.json', { name: 'Planechase', life: 20, order: 1 });
  write('teams.json', { name: 'Teams', life: 50, sharedLife: true });
  write('broken.json', '{ "name": ');
  write('nolife.json', { name: 'No life' });
  write('Bad Name.json', { name: 'Bad', life: 20 });
  write('custom.json', { name: 'Not allowed', life: 20 });
  write('notes.txt', 'ignored');
  const srv = await startServer({ env: { GAMEMODES_DIR: dir } });
  try {
    const gm = await admin(srv);
    const st = await nextState(gm, (s) => Array.isArray(s.formats));
    assert.deepEqual(st.formats.map((f) => f.id), ['planechase', 'archenemy', 'teams', 'custom']);
    for (const f of ['broken.json', 'nolife.json', 'Bad Name.json', 'custom.json']) assert.match(srv.log(), new RegExp(`${f} skipped`));
    // A mode from the folder sets life and shared life like the bundled ones.
    await call(gm, 'admin:settings', { format: 'teams' });
    const s2 = await nextState(gm, (s) => s.settings.format === 'teams');
    assert.equal(s2.settings.startingLife, 50);
    assert.equal(s2.settings.sharedLife, true);
    assert.equal((await call(gm, 'admin:settings', { format: 'commander' })).error, 'err.formatUnknown');
  } finally {
    await srv.stop();
  }
});

test('a missing game modes folder leaves only the custom life total', async () => {
  const srv = await startServer({ env: { GAMEMODES_DIR: path.join(os.tmpdir(), 'vibelife-no-such-folder') } });
  try {
    const gm = await admin(srv);
    const st = await nextState(gm, (s) => Array.isArray(s.formats));
    assert.deepEqual(st.formats.map((f) => f.id), ['custom']);
    assert.match(srv.log(), /Game modes: cannot read/);
  } finally {
    await srv.stop();
  }
});
