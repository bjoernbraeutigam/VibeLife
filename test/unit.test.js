// Pure helpers shared by server and pages (public/common.js, public/i18n.js, public/avatars.js).
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const VL = require('../public/common.js');
const I18N = require('../public/i18n.js');
const AVATARS = require('../public/avatars.js');

const player = (id, life, cmd = {}, team = null) => ({ id, name: id, life, cmd, team });

test('isDead: 0 life or 21 commander damage from one commander', () => {
  assert.equal(VL.isDead(player('a', 1)), false);
  assert.equal(VL.isDead(player('a', 0)), true);
  assert.equal(VL.isDead(player('a', -3)), true);
  assert.equal(VL.isDead(player('a', 40, { b: 20, c: 20 })), false);
  assert.equal(VL.isDead(player('a', 40, { b: 21 })), true);
  assert.equal(VL.isDead(player('a', 40, { 'b:2': 21 })), true, 'second commander counts on its own');
});

test('cmdValue reads first and second commander', () => {
  const p = player('a', 40, { b: 3, 'b:2': 5 });
  assert.equal(VL.cmdValue(p, 'b'), 3);
  assert.equal(VL.cmdValue(p, 'b', 2), 5);
  assert.equal(VL.cmdValue(p, 'c'), 0);
});

test('winner: last side standing, teams count as one side', () => {
  const st = { phase: 'running', players: [player('a', 10), player('b', 0), player('c', 5)] };
  assert.equal(VL.winner(st), null);
  st.players[2].life = 0;
  assert.equal(VL.winner(st).players[0].id, 'a');
  const teams = { phase: 'running', players: [player('a', 10, {}, 1), player('b', 0, {}, 1), player('c', 0)] };
  assert.equal(VL.winner(teams).team, 1);
  assert.equal(VL.winner({ ...st, phase: 'lobby' }), null);
});

test('esc escapes HTML', () => {
  assert.equal(VL.esc(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
});

test('textOn picks a readable text colour', () => {
  assert.equal(VL.textOn('#ffffff'), '#111');
  assert.equal(VL.textOn('#000000'), '#fff');
});

test('tableLayout: n seats inside the table, for every shape', () => {
  for (const shape of ['round', 'rect', 'square']) {
    for (let n = 1; n <= 8; n++) {
      const seats = VL.tableLayout(shape, n);
      assert.equal(seats.length, n, `${shape} ${n}`);
      for (const s of seats) assert.ok(s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1, `${shape} ${n} ${JSON.stringify(s)}`);
    }
  }
});

test('orderFrom starts with the given player and keeps the seat order', () => {
  const table = { seats: VL.tableLayout('round', 4).map((s, i) => ({ ...s, pid: 'p' + i })) };
  const all = VL.orderFrom({ table }, 'p0');
  assert.equal(all.length, 4);
  const from2 = VL.orderFrom({ table }, all[2]);
  assert.deepEqual(from2, [...all.slice(2), ...all.slice(0, 2)]);
});

test('fmtTime formats minutes, overtime with +', () => {
  assert.equal(VL.fmtTime(65000), '1:05');
  assert.equal(VL.fmtTime(-5000), '+0:05', 'overtime');
});

test('translations: English and German have the same keys and placeholders', () => {
  const src = fs.readFileSync(path.join(__dirname, '../public/i18n.js'), 'utf8');
  const keys = (lang) => {
    const out = new Map();
    const re = /^\s*'([^']+)':\s*(['"`])((?:\\.|(?!\2).)*)\2/gm;
    const block = src.slice(src.indexOf(`const ${lang} = {`), src.indexOf('};', src.indexOf(`const ${lang} = {`)));
    for (const m of block.matchAll(re)) out.set(m[1], [...m[3].matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join());
    return out;
  };
  const en = keys('en'), de = keys('de');
  assert.ok(en.size > 100, 'parsed English keys');
  assert.deepEqual([...en.keys()].filter((k) => !de.has(k)), [], 'missing in German');
  assert.deepEqual([...de.keys()].filter((k) => !en.has(k)), [], 'missing in English');
  for (const [k, ph] of en) assert.equal(de.get(k), ph, `placeholders of ${k}`);
  assert.deepEqual(I18N.ids, ['en', 'de']);
});

test('every translation key used in the pages exists', () => {
  const pub = path.join(__dirname, '../public');
  const used = new Set();
  for (const f of fs.readdirSync(pub).filter((f) => /\.(html|js)$/.test(f) && f !== 'i18n.js')) {
    const s = fs.readFileSync(path.join(pub, f), 'utf8');
    for (const m of s.matchAll(/data-i18n(?:-html|-placeholder|-title|-aria)?="([^"]+)"/g)) used.add(m[1]);
    for (const m of s.matchAll(/\bt\('([a-zA-Z]+\.[a-zA-Z0-9.]+)'/g)) used.add(m[1]);
  }
  const missing = [...used].filter((k) => I18N.t(k) === k);
  assert.deepEqual(missing, []);
});

test('avatars: unique ids, enough for 8 players', () => {
  assert.equal(new Set(AVATARS.ids).size, AVATARS.ids.length);
  assert.ok(AVATARS.ids.length >= 8);
});

test('license notices are up to date with the installed dependencies', () => {
  const { execFileSync } = require('child_process');
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/licenses.mjs'), '--check'], { stdio: 'pipe' });
  const data = require('../public/licenses.json');
  assert.equal(data.app.version, require('../package.json').version);
  for (const dep of Object.keys(require('../package.json').dependencies)) {
    assert.ok(data.components.some((c) => c.name === dep), `${dep} listed`);
  }
  assert.ok(data.components.every((c) => c.license), 'every component has a license');
});

// The Android TV app runs the server in nodejs-mobile, which has no full ICU: regular
// expressions with \p{…} do not even compile there. The written-out ranges must match \p{Cc}\p{Cf}.
test('server code uses no Unicode property escapes (Android TV Node.js)', () => {
  const files = ['server.js', 'public/common.js', 'public/i18n.js', 'public/avatars.js'];
  for (const f of files) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(!/\\[pP]\{/.test(src), `${f} uses \\p{…}`);
  }
  const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const literal = /const CONTROL_CHARS = (\/.*\/gu);/.exec(src)[1];
  const written = new Function(`return ${literal}`)();
  const property = /[\p{Cc}\p{Cf}]/u;
  for (let c = 0; c <= 0x10ffff; c++) {
    if (c >= 0xd800 && c <= 0xdfff) continue;
    const ch = String.fromCodePoint(c);
    written.lastIndex = 0;
    if (written.test(ch) !== property.test(ch)) assert.fail(`U+${c.toString(16)} differs`);
  }
});
