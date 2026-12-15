// Stages the server for the Android TV app (server on the TV) into <out>: the same files as the
// desktop app (scripts/stage-server.mjs), adapted to nodejs-mobile, which has no ICU. There,
// regular expressions with Unicode property escapes (\p{…}) do not compile, so the build replaces
// the known ones with ASCII equivalents and fails if any other is left.
//   node android-tv/scripts/stage-server.mjs <out dir>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = resolve(process.argv[2] || '');
if (!process.argv[2]) throw new Error('usage: node android-tv/scripts/stage-server.mjs <out dir>');
execFileSync(process.execPath, [join(root, 'scripts', 'stage-server.mjs'), out], { stdio: 'inherit' });

// path-to-regexp (Express routing) checks route parameter names with \p{ID_Start}/\p{ID_Continue}.
// VibeLife's routes only use ASCII names, so ASCII letters, digits, "_" and "$" are enough.
const replacements = [
  ['node_modules/path-to-regexp/dist/index.js', [
    ['\\p{ID_Start}', 'A-Za-z'],
    ['\\p{ID_Continue}', '\\w'],
  ]],
];
for (const [file, pairs] of replacements) {
  const path = join(out, file);
  let src = readFileSync(path, 'utf8');
  for (const [from, to] of pairs) {
    if (!src.includes(from)) throw new Error(`${file}: "${from}" not found (dependency changed?)`);
    src = src.split(from).join(to);
  }
  writeFileSync(path, src);
}

const left = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(c|m)?js$/.test(e.name) && /\\[pP]\{/.test(readFileSync(p, 'utf8'))) left.push(relative(out, p));
  }
})(out);
// public/ runs in the browser, which has full Unicode support.
const server = left.filter((f) => !f.startsWith('public' + '/') && !f.endsWith('.min.js'));
if (server.length) throw new Error(`Unicode property escapes left (no ICU in nodejs-mobile): ${server.join(', ')}`);
console.log('Server staged for Android (no Unicode property escapes left).');
