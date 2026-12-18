// Copies the VibeLife server (server.js, server/, public/, gamemodes/, the production dependency files it really uses)
// into desktop/stage/server, which the Electrobun build bundles into the app.
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const desktop = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(desktop, '..');

rmSync(join(desktop, 'stage'), { recursive: true, force: true });
execSync(`node "${join(root, 'scripts', 'stage-server.mjs')}" "${join(desktop, 'stage', 'server')}"`, { stdio: 'inherit' });
