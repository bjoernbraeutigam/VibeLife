// Removes every file from <app>/node_modules that VibeLife does not use at runtime (see
// runtime-files.mjs). Run on a copy after `npm ci --omit=dev`: the desktop build (stage.mjs) and the
// container image do this, so they ship only the needed files and their license files.
//   node scripts/prune-deps.mjs <app dir>
import { readdirSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runtimeFiles } from './runtime-files.mjs';

const app = resolve(process.argv[2] || '.');
const keep = runtimeFiles(app).files;
let removed = 0, kept = 0, bytes = 0;

function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      walk(p);
      if (!readdirSync(p).length) rmdirSync(p);
    } else if (keep.has(p)) {
      kept++;
      bytes += statSync(p).size;
    } else {
      rmSync(p, { force: true });
      removed++;
    }
  }
}
walk(join(app, 'node_modules'));
console.log(`node_modules: kept ${kept} files (${(bytes / 1e6).toFixed(1)} MB), removed ${removed}`);
