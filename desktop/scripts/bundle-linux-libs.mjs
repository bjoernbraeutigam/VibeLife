// Makes the Linux app self-contained for the AppImage: copies WebKitGTK, GTK, Ayatana AppIndicator
// and everything else they need into the app, so only a basic desktop system is required.
//
//   <app>/bin/libNativeWrapper.so                   RUNPATH $ORIGIN/lib/<triplet>
//   <app>/bin/lib/<triplet>/*.so*                   RUNPATH $ORIGIN
//   <app>/bin/lib/<triplet>/webkit2gtk-4.1/         WebKit's helper processes (RUNPATH $ORIGIN/..)
//
// Libraries are found through RUNPATH, not LD_LIBRARY_PATH, so programs the app starts (the
// browser opened for the dashboard) do not pick up the bundled copies.
//
// WebKit starts its helper processes from a path compiled into libwebkit2gtk
// (/usr/lib/<triplet>/webkit2gtk-4.1). The bundled copy gets the same-length relative path
// ././/lib/<triplet>/webkit2gtk-4.1 instead; Electrobun runs the app with <app>/bin as the
// working directory, so it points to the bundled helpers.
//
// Not bundled: the libraries on the AppImage exclude list (glibc, graphics drivers, X11/Wayland,
// fontconfig, …), which have to come from the system. List from
// https://github.com/AppImageCommunity/pkg2appimage/blob/master/excludelist
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const EXCLUDE = new Set(`
ld-linux.so.2 ld-linux-x86-64.so.2 ld-linux-aarch64.so.1 libanl.so.1 libBrokenLocale.so.1 libcidn.so.1
libc.so.6 libdl.so.2 libm.so.6 libmvec.so.1 libnss_compat.so.2 libnss_dns.so.2 libnss_files.so.2
libnss_hesiod.so.2 libnss_nisplus.so.2 libnss_nis.so.2 libpthread.so.0 libresolv.so.2 librt.so.1
libthread_db.so.1 libutil.so.1 libstdc++.so.6 libGL.so.1 libEGL.so.1 libGLdispatch.so.0 libGLX.so.0
libOpenGL.so.0 libdrm.so.2 libglapi.so.0 libgbm.so.1 libxcb.so.1 libX11.so.6 libX11-xcb.so.1
libwayland-client.so.0 libasound.so.2 libfontconfig.so.1 libfreetype.so.6 libharfbuzz.so.0
libcom_err.so.2 libexpat.so.1 libgcc_s.so.1 libgpg-error.so.0 libICE.so.6 libSM.so.6
libusb-1.0.so.0 libuuid.so.1 libz.so.1 libjack.so.0 libpipewire-0.3.so.0 libxcb-dri3.so.0
libxcb-dri2.so.0 libfribidi.so.0 libgmp.so.10
`.split(/\s+/).filter(Boolean));

const WEBKIT_HELPERS = ['WebKitWebProcess', 'WebKitNetworkProcess', 'WebKitGPUProcess'];
const INJECTED_BUNDLE = join('injected-bundle', 'libwebkit2gtkinjectedbundle.so');

// soname -> resolved path of every library a file needs (ldd lists the whole closure).
function deps(file, libPath) {
  const out = execFileSync('ldd', [file], { encoding: 'utf8', env: { ...process.env, LD_LIBRARY_PATH: libPath } });
  const map = new Map();
  for (const line of out.split('\n')) {
    const m = line.match(/^\s*(\S+)\s+=>\s+(not found|\S+)/);
    if (m) map.set(m[1], m[2]);
  }
  return map;
}

function setRunpath(file, runpath) {
  chmodSync(file, 0o755);
  execFileSync('patchelf', ['--set-rpath', runpath, file], { stdio: 'inherit' });
}

export function bundleLinuxLibs(appRoot) {
  const binDir = join(appRoot, 'bin');
  const wrapper = join(binDir, 'libNativeWrapper.so');
  const own = new Set(readdirSync(binDir)); // libasar.so & co. come with the app

  const wrapperDeps = deps(wrapper, binDir);
  const webkitLib = wrapperDeps.get('libwebkit2gtk-4.1.so.0');
  if (!webkitLib || webkitLib === 'not found') throw new Error('libwebkit2gtk-4.1 not installed on the build machine');
  const sysLibDir = dirname(realpathSync(webkitLib)); // e.g. /usr/lib/x86_64-linux-gnu
  const sysWebkitDir = join(sysLibDir, 'webkit2gtk-4.1');
  if (!sysWebkitDir.startsWith('/usr/')) throw new Error(`Unexpected WebKit location ${sysWebkitDir}`);
  const triplet = basename(sysLibDir);
  const libDir = join(binDir, 'lib', triplet);
  const webkitDir = join(libDir, 'webkit2gtk-4.1');
  mkdirSync(join(webkitDir, 'injected-bundle'), { recursive: true });

  // WebKit's helper processes and injected bundle: they are started / loaded by path, not linked.
  const extras = [...WEBKIT_HELPERS.map((h) => join(sysWebkitDir, h)), join(sysWebkitDir, INJECTED_BUNDLE)];
  const roots = [[wrapper, wrapperDeps]];
  for (const src of extras) {
    if (!existsSync(src)) {
      if (src.endsWith('GPUProcess')) continue; // only in newer WebKitGTK
      throw new Error(`Missing ${src}`);
    }
    const dest = join(webkitDir, src.slice(sysWebkitDir.length + 1));
    copyFileSync(src, dest);
    roots.push([dest, deps(src, binDir)]);
    setRunpath(dest, src.includes('injected-bundle') ? '$ORIGIN/../..' : '$ORIGIN/..');
  }

  // Copy the closure of all of them, minus the system libraries.
  const copied = new Map();
  const sources = [];
  const missing = [];
  for (const [, map] of roots) {
    for (const [soname, path] of map) {
      if (EXCLUDE.has(soname) || own.has(soname) || copied.has(soname)) continue;
      if (path === 'not found') { missing.push(soname); continue; }
      const dest = join(libDir, soname);
      copyFileSync(realpathSync(path), dest);
      sources.push(realpathSync(path));
      copied.set(soname, dest);
    }
  }
  if (missing.length) throw new Error(`Libraries missing on the build machine: ${[...new Set(missing)].join(', ')}`);

  // Point the bundled libwebkit2gtk to the bundled helpers (same length, see above).
  const webkitCopy = copied.get('libwebkit2gtk-4.1.so.0');
  const from = Buffer.from(sysWebkitDir);
  const to = Buffer.from('././' + sysWebkitDir.slice('/usr'.length));
  if (to.length !== from.length) throw new Error('WebKit path patch must keep the length');
  const bin = readFileSync(webkitCopy);
  let hits = 0;
  for (let i = bin.indexOf(from); i !== -1; i = bin.indexOf(from, i + from.length)) {
    to.copy(bin, i);
    hits++;
  }
  if (!hits) throw new Error(`${sysWebkitDir} not found in ${webkitCopy}`);
  writeFileSync(webkitCopy, bin);

  writeLibraryNotices(appRoot, [...sources, ...extras.filter((f) => existsSync(f))]);

  for (const file of copied.values()) setRunpath(file, '$ORIGIN');
  setRunpath(wrapper, `$ORIGIN/lib/${triplet}`);

  console.log(`Bundled ${copied.size} libraries and the WebKit helpers into bin/lib/${triplet} (WebKit path patched ${hits}×)`);
}

// License notices of the bundled libraries (LGPL and others): the Debian/Ubuntu copyright file of
// every package they come from, plus a list with versions and where to get the sources, in
// <app>/licenses/linux-libraries. Needs dpkg (the CI runner is Ubuntu); skipped with a warning otherwise.
export function writeLibraryNotices(appRoot, files) {
  const dpkg = (...args) => execFileSync(args[0], args.slice(1), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  try { dpkg('dpkg-query', '--version'); } catch {
    console.warn('dpkg not found: license notices of the bundled libraries are NOT included');
    return;
  }
  const packages = new Map(); // package -> [file names]
  for (const file of files) {
    let owner = null;
    for (const p of [file, file.replace(/^\/usr\/lib\//, '/lib/')]) {
      try { owner = dpkg('dpkg-query', '-S', p).split(':')[0]; break; } catch { /* try the next spelling */ }
    }
    if (!owner) throw new Error(`No package owns ${file}`);
    if (!packages.has(owner)) packages.set(owner, []);
    packages.get(owner).push(basename(file));
  }
  const out = join(appRoot, 'licenses', 'linux-libraries');
  mkdirSync(out, { recursive: true });
  const os = readFileSync('/etc/os-release', 'utf8').match(/^PRETTY_NAME="?([^"\n]+)/m)[1];
  let index = `Libraries bundled with the VibeLife AppImage (taken from ${os}).\n` +
    'Each package\'s copyright and license terms are in <package>.copyright next to this file.\n' +
    'Sources of these exact versions: apt-get source <source>=<version>, or the distribution\'s\n' +
    'source archive (https://launchpad.net/ubuntu/+source/<source>/<version>, https://sources.debian.org/src/<source>/<version>/).\n\n' +
    'package | version | source | files\n';
  for (const [name, libs] of [...packages].sort(([a], [b]) => a.localeCompare(b))) {
    const [version, source] = dpkg('dpkg-query', '-W', '-f', '${Version}\t${source:Package}', name).split('\t');
    const pkgName = name.replace(/:.*/, '');
    const copyright = `/usr/share/doc/${pkgName}/copyright`;
    if (!existsSync(copyright)) throw new Error(`Missing ${copyright}`);
    copyFileSync(copyright, join(out, `${pkgName}.copyright`));
    index += `${pkgName} | ${version} | ${source} | ${libs.sort().join(', ')}\n`;
  }
  writeFileSync(join(out, 'README.txt'), index);
  console.log(`License notices of ${packages.size} packages in licenses/linux-libraries`);
}
