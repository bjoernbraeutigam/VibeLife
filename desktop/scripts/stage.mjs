// Copies the VibeLife server (server.js, public/, gamemodes/, the production dependency files it really uses)
// into desktop/stage/server, which the Electrobun build bundles into the app.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const desktop = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(desktop, '..');
const out = join(desktop, 'stage', 'server');

rmSync(join(desktop, 'stage'), { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ['server.js', 'package.json', 'package-lock.json']) cpSync(join(root, f), join(out, f));
cpSync(join(root, 'public'), join(out, 'public'), { recursive: true });
cpSync(join(root, 'gamemodes'), join(out, 'gamemodes'), { recursive: true });

execSync('npm ci --omit=dev --ignore-scripts --no-audit --no-fund', { cwd: out, stdio: 'inherit' });
execSync(`node "${join(root, 'scripts', 'prune-deps.mjs')}" "${out}"`, { stdio: 'inherit' });
console.log(`Server staged in ${out}`);
