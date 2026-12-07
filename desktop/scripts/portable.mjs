// Packs the built app for release: a DMG on macOS, a portable archive
// (unpack and start, no installer) on Windows and Linux.
//
//   macOS    VibeLife-<version>-macos-arm64.dmg     VibeLife.app + link to Applications
//   Windows  VibeLife-<version>-windows-x64.zip     VibeLife\VibeLife.cmd starts bin\launcher.exe
//   Linux    VibeLife-<version>-linux-x64.tar.gz    VibeLife/VibeLife.sh starts bin/launcher
//
// Usage: node scripts/portable.mjs [stable|dev]   (after `hutch electrobun build`)
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const desktop = fileURLToPath(new URL('..', import.meta.url));
const env = process.argv[2] || 'stable';
const { version } = JSON.parse(readFileSync(join(desktop, '..', 'package.json'), 'utf8'));

const buildRoot = join(desktop, 'build');
const target = readdirSync(buildRoot).find((d) => d.startsWith(`${env}-`));
if (!target) throw new Error(`No ${env} build in ${buildRoot}`);
const [, os, arch] = target.split('-'); // e.g. stable-win-x64
const buildDir = join(buildRoot, target);
// The app is the only folder; on Windows Electrobun also leaves its setup files next to it.
const entries = readdirSync(buildDir).filter((e) => !e.startsWith('.') && statSync(join(buildDir, e)).isDirectory());
if (entries.length !== 1) throw new Error(`Expected one app folder in ${buildDir}, found: ${readdirSync(buildDir).join(', ')}`);
const app = entries[0];
const appDir = join(buildDir, app);

// Show the layout in the build log.
function tree(dir, depth) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    console.log('  ' + relative(buildDir, p));
    if (depth > 1 && statSync(p).isDirectory() && !e.endsWith('.app')) tree(p, depth - 1);
  }
}
console.log(`App layout (${target}):`);
tree(appDir, 2);

function findLauncher(exe) {
  const candidates = [join('bin', exe), exe];
  const hit = candidates.find((c) => existsSync(join(appDir, c)));
  if (!hit) throw new Error(`Launcher ${exe} not found in ${appDir}`);
  return hit;
}

const outDir = join(desktop, 'portable');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir);
const osName = os === 'win' ? 'windows' : os;
const base = `VibeLife-${version}-${osName}-${arch}`;
let out;

if (os === 'macos') {
  // DMG with the (ad-hoc signed) app and a link to drag it into Applications.
  const stage = mkdtempSync(join(tmpdir(), 'vibelife-dmg-'));
  execFileSync('ditto', [appDir, join(stage, app)], { stdio: 'inherit' });
  symlinkSync('/Applications', join(stage, 'Applications'));
  out = join(outDir, `${base}.dmg`);
  execFileSync('hdiutil', ['create', '-quiet', '-volname', 'VibeLife', '-srcfolder', stage, '-fs', 'HFS+', '-format', 'UDZO', out], { stdio: 'inherit' });
  rmSync(stage, { recursive: true, force: true });
} else if (os === 'win') {
  const launcher = findLauncher('launcher.exe').replace(/\//g, '\\');
  writeFileSync(join(appDir, 'VibeLife.cmd'), `@echo off\r\nstart "" /D "%~dp0" "%~dp0${launcher}"\r\n`);
  out = join(outDir, `${base}.zip`);
  // Windows 10+ ships bsdtar, which writes zip files with -a.
  execFileSync('tar', ['-a', '-c', '-f', out, '-C', buildDir, app], { stdio: 'inherit' });
} else if (os === 'linux') {
  const launcher = findLauncher('launcher');
  const script = join(appDir, 'VibeLife.sh');
  writeFileSync(script, `#!/bin/sh\ncd "$(dirname "$(readlink -f "$0")")" && exec ./${launcher} "$@"\n`);
  chmodSync(script, 0o755);
  out = join(outDir, `${base}.tar.gz`);
  execFileSync('tar', ['-czf', out, '-C', buildDir, app], { stdio: 'inherit' });
} else {
  throw new Error(`Unknown platform in ${target}`);
}

console.log(`Package: ${relative(desktop, out)} (${(statSync(out).size / 1e6).toFixed(1)} MB)`);
