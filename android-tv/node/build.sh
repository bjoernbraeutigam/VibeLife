#!/usr/bin/env bash
# Builds Node.js for Android from the official source (version and hash in node.env) and puts
#   out/<abi>/node              the node program (named libnode.so in the APK)
#   out/<abi>/libc++_shared.so  the C++ library it needs (from the NDK)
#   out/LICENSE                 the Node.js license (with its bundled libraries)
#
#   android-tv/node/build.sh <abi> [<abi> …]     abi: arm64-v8a, armeabi-v7a or x86_64
#
# Needs: Linux x86_64, the Android NDK (ANDROID_NDK_HOME), Python 3, make, clang, and for
# armeabi-v7a the 32-bit host libraries (gcc-multilib g++-multilib). Takes 1–3 hours per ABI.
#
# Android is not a supported platform of Node.js; two small fixes to its build files are applied:
#  - zlib asks the NDK's cpufeatures library for CPU features, which is not linked: it uses
#    getauxval() like on Linux instead.
#  - V8's build conditions leave out android: the host mksnapshot (x64 simulating arm64) then
#    misses handler-outside-simulator.cc.
# V8's host tools are built with clang (GCC cannot compile them for a 32-bit host).
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=node.env
. "$here/node.env"
: "${ANDROID_NDK_HOME:?set ANDROID_NDK_HOME to the Android NDK $NDK_VERSION}"
[ $# -gt 0 ] || { echo "usage: $0 <abi> [<abi> …]" >&2; exit 2; }
api=24 # minSdk of the app
jobs=${JOBS:-$(nproc)}
toolchain="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64"
work="$here/work"
mkdir -p "$work" "$here/out"

tarball="$work/node-v$NODE_VERSION.tar.xz"
if [ ! -f "$tarball" ]; then
  curl -fsSL -o "$tarball.part" "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION.tar.xz"
  mv "$tarball.part" "$tarball"
fi
echo "$NODE_SHA256  $tarball" | sha256sum -c -

for abi in "$@"; do
  case "$abi" in
    arm64-v8a)   cpu=arm64; triple=aarch64-linux-android;     lib=aarch64-linux-android; host="-m64" ;;
    armeabi-v7a) cpu=arm;   triple=armv7a-linux-androideabi;  lib=arm-linux-androideabi; host="-m32" ;;
    x86_64)      cpu=x64;   triple=x86_64-linux-android;      lib=x86_64-linux-android;  host="-m64" ;;
    *) echo "unknown ABI: $abi" >&2; exit 2 ;;
  esac
  src="$work/$abi/node-v$NODE_VERSION"
  if [ ! -d "$src" ]; then
    mkdir -p "$work/$abi"
    tar -xJf "$tarball" -C "$work/$abi"
    sed -i "s/'defines': \[ 'ARMV8_OS_ANDROID' \]/'defines': [ 'ARMV8_OS_LINUX' ]/" "$src/deps/zlib/zlib.gyp"
    python3 - "$src/tools/v8_gypfiles/v8.gyp" <<'PY'
import sys
p = sys.argv[1]; s = open(p).read()
fixes = [
    ('(OS in "linux mac ios openharmony")) or ((_toolset=="host" and host_arch=="x64" or _toolset=="target" and target_arch=="x64") and (OS in "linux mac openharmony"))',
     '(OS in "linux mac ios openharmony android")) or ((_toolset=="host" and host_arch=="x64" or _toolset=="target" and target_arch=="x64") and (OS in "linux mac openharmony android"))'),
    ('target_arch=="x64") and (OS in "linux mac win openharmony")', 'target_arch=="x64") and (OS in "linux mac win openharmony android")'),
]
for old, new in fixes:
    if old not in s: sys.exit('v8.gyp fix did not apply: ' + old[:60])
    s = s.replace(old, new)
open(p, 'w').write(s)
PY
  fi
  (
    cd "$src"
    export PATH="$PATH:$toolchain/bin"
    export CC="$toolchain/bin/$triple$api-clang" CXX="$toolchain/bin/$triple$api-clang++"
    export CC_host="clang $host" CXX_host="clang++ $host"
    # V8 uses atomics wider than the CPU's own; clang leaves them to libatomic.
    export LDFLAGS_host="-latomic"
    export GYP_DEFINES="target_arch=$cpu v8_target_arch=$cpu android_target_arch=$cpu host_os=linux OS=android android_ndk_path=$ANDROID_NDK_HOME"
    [ -f config.gypi ] || ./configure --dest-cpu="$cpu" --dest-os=android --openssl-no-asm --cross-compiling --with-intl=small-icu
    make -j"$jobs"
  )
  mkdir -p "$here/out/$abi"
  "$toolchain/bin/llvm-strip" -o "$here/out/$abi/node" "$src/out/Release/node"
  chmod 755 "$here/out/$abi/node"
  "$toolchain/bin/llvm-strip" -o "$here/out/$abi/libc++_shared.so" "$toolchain/sysroot/usr/lib/$lib/libc++_shared.so"
  cp "$src/LICENSE" "$here/out/LICENSE"
  echo "$NODE_VERSION" > "$here/out/$abi/VERSION"
  echo "Built Node.js $NODE_VERSION for $abi: $here/out/$abi"
done
