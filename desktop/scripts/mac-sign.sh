#!/bin/sh
# Re-signs the macOS app ad hoc and rebuilds the DMG.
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
dmg=$(ls artifacts/*.dmg | head -n 1)

codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"

stage=$(mktemp -d)
cp -R "$app" "$stage/"
ln -s /Applications "$stage/Applications"
rm -f "$dmg"
hdiutil create -quiet -volname "$(basename "$app" .app)" -srcfolder "$stage" -fs HFS+ -format UDZO "$dmg"
rm -rf "$stage"
echo "Ad-hoc signiert: $app → $dmg"
