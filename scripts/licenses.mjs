// Writes the license notices that the about page (/about) shows and links to:
//   public/licenses.json  components with version, license and link (for the page)
//   public/licenses.txt   VibeLife's own license and the full license text of every component
// Sources: the dependency packages VibeLife uses at runtime (runtime-files.mjs; exactly what server,
// desktop app and container ship), the compiled Tailwind CSS, and licenses/*.txt for the desktop
// runtime (Electrobun, Bun) and the Node.js runtime of the Android TV app (nodejs-mobile).
// Run after changing dependencies: npm run licenses (a test checks that the files are up to date).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtimeFiles } from './runtime-files.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const pkg = JSON.parse(read('package.json'));

function licenseText(dir) {
  const file = readdirSync(dir).find((f) => /^(licen[sc]e|copying|ofl)(\.|$|-)/i.test(f));
  return file ? readFileSync(join(dir, file), 'utf8').trim() : null;
}

function repoUrl(p) {
  const r = typeof p.repository === 'string' ? p.repository : p.repository && p.repository.url;
  const url = p.homepage || r || '';
  return url.replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:\/\//, 'https://').replace(/^github:/, 'https://github.com/');
}

// Only the packages VibeLife really uses at runtime (the ones the builds ship, see prune-deps.mjs).
const npm = [];
for (const { dir, pj: p } of runtimeFiles(root).packages) {
  const text = licenseText(dir);
  if (!text) throw new Error(`No license file in ${dir}`);
  npm.push({ name: p.name, version: p.version, license: p.license, url: repoUrl(p), text, group: p.name.startsWith('@fontsource/') ? 'fonts' : 'npm' });
}
npm.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
// The same package version can be installed in several places: list it once.
for (let i = npm.length - 1; i > 0; i--) if (npm[i].name === npm[i - 1].name && npm[i].version === npm[i - 1].version) npm.splice(i, 1);

// Shipped as compiled CSS (public/css), not as a package.
const tw = JSON.parse(read('node_modules/tailwindcss/package.json'));
const tailwind = { name: 'tailwindcss', version: tw.version, license: tw.license, url: 'https://tailwindcss.com', text: licenseText(join(root, 'node_modules/tailwindcss')), group: 'css' };

// Desktop app only (Hutch/Electrobun build), license files kept in licenses/.
const electrobun = /electrobun:\s*\{[^}]*version:\s*"([^"]+)"/.exec(read('desktop/hutch.config.ts'))[1];
const desktop = [
  { name: 'Electrobun', version: electrobun, license: 'MIT', url: 'https://github.com/blackboardsh/electrobun', text: read('licenses/electrobun.txt').trim(), group: 'desktop' },
  { name: 'Bun', version: `(with Electrobun ${electrobun})`, license: 'MIT; includes JavaScriptCore/WebKit (LGPL-2.1) and other libraries', url: 'https://bun.sh/docs/project/licensing', text: read('licenses/bun.txt').trim(), group: 'desktop' },
];

// Android TV app only (server on the TV): the embedded Node.js, version from app/build.gradle.kts.
const nodeMobile = /nodeMobileVersion = "([^"]+)"/.exec(read('android-tv/app/build.gradle.kts'))[1];
const android = [
  { name: 'nodejs-mobile (Node.js)', version: nodeMobile, license: 'MIT; includes V8, OpenSSL, ICU and other libraries (see text)', url: 'https://github.com/nodejs-mobile/nodejs-mobile', text: read('licenses/nodejs-mobile.txt').trim(), group: 'android' },
];

const all = [...npm, tailwind, ...desktop, ...android];
const json = {
  app: { name: 'VibeLife', version: pkg.version, license: pkg.license, source: repoUrl(pkg).replace(/#readme$/, '') },
  components: all.map(({ text, ...c }) => c),
};

const rule = '='.repeat(78);
let txt = `VibeLife ${pkg.version}\nLicense notices\n\n${rule}\nVibeLife — ${pkg.license}\nSource code: ${json.app.source}\n${rule}\n\n${read('LICENSE').trim()}\n`;
for (const c of all) {
  txt += `\n\n${rule}\n${c.name} ${c.version} — ${c.license}\n${c.url}\n${rule}\n\n${c.text}\n`;
}

const files = { 'public/licenses.json': JSON.stringify(json, null, 1) + '\n', 'public/licenses.txt': txt };
if (process.argv.includes('--check')) {
  // Used by the tests: fail if the files don't match the installed dependencies.
  const stale = Object.entries(files).filter(([f, content]) => !existsSync(join(root, f)) || read(f) !== content);
  if (stale.length) {
    console.error(`Out of date: ${stale.map(([f]) => f).join(', ')}. Run: npm run licenses`);
    process.exit(1);
  }
} else {
  for (const [f, content] of Object.entries(files)) writeFileSync(join(root, f), content);
  console.log(`Wrote public/licenses.json and public/licenses.txt (${all.length} components)`);
}
