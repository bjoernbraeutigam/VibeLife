// The files of node_modules that VibeLife really uses at runtime, found by following require()
// from server.js through the app's own files (server/, public/), plus the files the server reads
// or serves by path (Socket.IO browser client, the font files the CSS uses). Shared by prune-deps.mjs (what server, desktop app and container
// ship) and licenses.mjs (what the about page lists).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';

const BUILTIN = new Set(builtinModules);
const REQUIRE = /\brequire\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g;
// Socket.IO serves its browser client from this file (/socket.io/socket.io.js).
const SERVED = ['socket.io/client-dist/socket.io.js'];

// Package directory (…/node_modules/name or …/node_modules/@scope/name) of a file, or null.
function packageDir(file) {
  const parts = file.split(sep);
  const i = parts.lastIndexOf('node_modules');
  if (i < 0) return null;
  return parts.slice(0, i + (parts[i + 1].startsWith('@') ? 3 : 2)).join(sep);
}

export function runtimeFiles(root) {
  const files = new Set();
  const packages = new Map(); // package dir -> package.json
  const addPackage = (dir) => {
    if (!dir || packages.has(dir)) return;
    const pj = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    packages.set(dir, pj);
    files.add(join(dir, 'package.json'));
    // License files go along with every package that is shipped.
    for (const f of readdirSync(dir)) if (/^(licen[sc]e|copying|notice|ofl)(\.|$|-)/i.test(f)) files.add(join(dir, f));
  };
  const add = (file) => {
    if (files.has(file)) return false;
    files.add(file);
    addPackage(packageDir(file));
    return true;
  };

  const nm = join(root, 'node_modules');
  const own = new Set(); // the app's own files already read (they are shipped whole anyway)
  const queue = [join(root, 'server.js')];
  while (queue.length) {
    const file = queue.pop();
    if (file.startsWith(nm + sep) ? !add(file) : own.has(file)) continue;
    own.add(file);
    if (!/\.(c?js)$/.test(file)) continue;
    const req = createRequire(file);
    for (const m of readFileSync(file, 'utf8').matchAll(REQUIRE)) {
      const spec = m[2];
      if (BUILTIN.has(spec) || spec.startsWith('node:')) continue;
      let resolved;
      try { resolved = req.resolve(spec); } catch { continue; } // optional dependency that is not installed
      if (resolved.startsWith(root + sep) && !files.has(resolved) && !own.has(resolved)) queue.push(resolved);
    }
  }

  for (const f of SERVED) add(join(nm, f));
  // Fonts: only the files the built CSS refers to (served under /fonts).
  const cssDir = join(root, 'public', 'css');
  for (const css of readdirSync(cssDir).filter((f) => f.endsWith('.css'))) {
    for (const m of readFileSync(join(cssDir, css), 'utf8').matchAll(/url\(\s*["']?\/fonts\/([^"')]+)/g)) {
      const file = join(nm, '@fontsource', m[1]);
      if (!existsSync(file)) throw new Error(`${css} uses /fonts/${m[1]}, which does not exist`);
      add(file);
    }
  }
  for (const f of files) if (!existsSync(f)) throw new Error(`Missing ${relative(root, f)}`);
  return {
    files: new Set([...files].filter((f) => f.startsWith(nm + sep))),
    packages: [...packages.entries()].map(([dir, pj]) => ({ dir, pj })),
  };
}
