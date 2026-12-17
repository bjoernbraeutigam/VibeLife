// Packs the built app for release (no installer anywhere):
//
//   macOS    VibeLife-<version>-macos-arm64.dmg      VibeLife.app + link to Applications
//   Windows  VibeLife-<version>-windows-x64.zip      VibeLife\VibeLife.cmd starts bin\launcher.exe
//   Linux    VibeLife-<version>-linux-x64.AppImage   single file; AppRun starts bin/launcher
//            of the real app (not Electrobun's self-extractor, which would install to the user folder)
//
// Usage: node scripts/portable.mjs [stable|dev]   (after `hutch electrobun build`)
// Linux needs zstd, patchelf and appimagetool (https://github.com/AppImage/appimagetool, on the PATH or in $APPIMAGETOOL).
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleLinuxLibs } from './bundle-linux-libs.mjs';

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
  // On Linux the build is a self-extractor: bin/launcher unpacks Resources/<hash>.tar.zst into
  // ~/.local/share/<identifier>/<channel>/app, adds a menu entry and an uninstaller, then exits.
  // The AppImage carries the unpacked app instead, so it runs straight from the AppImage.
  const archives = readdirSync(join(appDir, 'Resources')).filter((f) => f.endsWith('.tar.zst'));
  if (archives.length !== 1) throw new Error(`Expected one .tar.zst in ${appDir}/Resources, found: ${archives.join(', ') || 'none'}`);
  const stage = mkdtempSync(join(tmpdir(), 'vibelife-appimage-'));
  const appImageDir = join(stage, 'VibeLife.AppDir');
  mkdirSync(appImageDir);
  execFileSync('tar', ['--zstd', '-xf', join(appDir, 'Resources', archives[0]), '-C', appImageDir], { stdio: 'inherit' });
  const inner = readdirSync(appImageDir);
  if (inner.length !== 1 || !existsSync(join(appImageDir, inner[0], 'bin', 'launcher'))) {
    throw new Error(`Unexpected archive layout in ${archives[0]}: ${inner.join(', ')}`);
  }
  // Electrobun's uninstaller (Resources/uninstall) and updater tools (bin/bspatch, bin/zig-zstd)
  // are not needed: an AppImage is removed by deleting it and updated by replacing it. About 26 MB.
  for (const f of ['Resources/uninstall', 'bin/bspatch', 'bin/zig-zstd']) rmSync(join(appImageDir, inner[0], f), { force: true });
  bundleLinuxLibs(join(appImageDir, inner[0]));
  const appRun = join(appImageDir, 'AppRun');
  // WebKitGTK & co. are bundled (bundle-linux-libs.mjs); only base libraries such as graphics
  // drivers, X11/Wayland and fontconfig come from the system. If one is missing, Electrobun only
  // reports "Failed to open native wrapper … FileNotFound", so AppRun names it first.
  const appRunScript = String.raw`#!/bin/sh
HERE="$(dirname "$(readlink -f "$0")")"
APP="$HERE/@INNER@"
missing="$(LD_LIBRARY_PATH="$APP/bin" ldd "$APP/bin/libNativeWrapper.so" 2>/dev/null | awk '/not found/ {print $1}' | sort -u | tr '
' ' ')"
if [ -n "$missing" ]; then
  msg="VibeLife cannot start: these system libraries are missing:
$missing

They belong to the basic desktop system (graphics, X11/Wayland, fonts).
Install the package that contains them with your distribution's package manager,
e.g. on Ubuntu / Debian:
  sudo apt install libgl1 libegl1 libgbm1 libx11-6 libx11-xcb1 libwayland-client0 libfontconfig1 libharfbuzz0b"
  echo "$msg" >&2
  if command -v zenity >/dev/null 2>&1; then zenity --error --title=VibeLife --no-wrap --text="$msg" 2>/dev/null
  elif command -v kdialog >/dev/null 2>&1; then kdialog --title VibeLife --error "$msg" 2>/dev/null
  elif command -v notify-send >/dev/null 2>&1; then notify-send -u critical VibeLife "$msg" 2>/dev/null
  fi
  exit 1
fi
cd "$APP" && exec ./bin/launcher "$@"
`;
  writeFileSync(appRun, appRunScript.replace('@INNER@', inner[0]));
  chmodSync(appRun, 0o755);
  writeFileSync(join(appImageDir, 'vibelife.desktop'), [
    '[Desktop Entry]',
    'Type=Application',
    'Name=VibeLife',
    'Comment=Life counter for Commander games',
    'Exec=VibeLife',
    'Icon=vibelife',
    'Categories=Game;',
    'Terminal=false',
    '',
  ].join('\n'));
  copyFileSync(join(desktop, 'assets', 'icon.png'), join(appImageDir, 'vibelife.png'));
  symlinkSync('vibelife.png', join(appImageDir, '.DirIcon'));
  out = join(outDir, `${base}.AppImage`);
  const tool = process.env.APPIMAGETOOL || 'appimagetool';
  // APPIMAGE_EXTRACT_AND_RUN: appimagetool is itself an AppImage; this way it runs without FUSE (CI).
  execFileSync(tool, ['--no-appstream', appImageDir, out], {
    stdio: 'inherit',
    env: { ...process.env, ARCH: arch === 'arm64' ? 'aarch64' : 'x86_64', APPIMAGE_EXTRACT_AND_RUN: '1' },
  });
  chmodSync(out, 0o755);
  rmSync(stage, { recursive: true, force: true });
} else {
  throw new Error(`Unknown platform in ${target}`);
}

console.log(`Package: ${relative(desktop, out)} (${(statSync(out).size / 1e6).toFixed(1)} MB)`);
