// Copies the VibeLife server (server.js, server/, public/, gamemodes/ and only the dependency files it really
// uses) into <out>. Used by the desktop build (desktop/scripts/stage.mjs) and the Android TV app.
//   node scripts/stage-server.mjs <out dir>
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || '');
if (!process.argv[2]) throw new Error('usage: node scripts/stage-server.mjs <out dir>');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ['server.js', 'package.json', 'package-lock.json']) cpSync(join(root, f), join(out, f));
cpSync(join(root, 'server'), join(out, 'server'), { recursive: true });
cpSync(join(root, 'public'), join(out, 'public'), { recursive: true });
cpSync(join(root, 'gamemodes'), join(out, 'gamemodes'), { recursive: true });

execSync('npm ci --omit=dev --ignore-scripts --no-audit --no-fund', { cwd: out, stdio: 'inherit' });
execSync(`node "${join(root, 'scripts', 'prune-deps.mjs')}" "${out}"`, { stdio: 'inherit' });
console.log(`Server staged in ${out}`);
