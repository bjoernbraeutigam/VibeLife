#!/bin/sh
# Re-signs the macOS app ad hoc.
#
# Electrobun only links a signature into the launcher binary, so the bundle
# signature is invalid. Downloaded with that, macOS reports the app as
# "damaged". With a valid ad-hoc signature, macOS instead says the developer
# cannot be verified, which users can allow under
# System Settings → Privacy & Security → Open Anyway.
# (Proper Developer ID signing and notarization needs an Apple Developer account.)
set -eu
cd "$(dirname "$0")/.."

env="${1:-stable}"
app=$(ls -d build/"$env"-macos-*/*.app | head -n 1)

codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
echo "Signed ad hoc: $app"
