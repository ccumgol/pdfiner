#!/usr/bin/env bash
# Has Apple notarize a signed .dmg and staples the ticket to it, so the disk
# image itself passes Gatekeeper (tauri-action notarizes only the app inside).
# Needs APPLE_ID, APPLE_PASSWORD (app-specific) and APPLE_TEAM_ID in the env.
#
#   bash scripts/notarize-dmg.sh path/to/PDFiner_1.0.0_universal.dmg
set -euo pipefail

DMG="${1:-}"
if [[ -z "$DMG" || ! -f "$DMG" ]]; then
  echo "Usage: bash scripts/notarize-dmg.sh <signed .dmg>" >&2
  exit 1
fi
for name in APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID; do
  if [[ -z "${!name:-}" ]]; then
    echo "$name is not set" >&2
    exit 1
  fi
done

echo "Checking the Developer ID signature on $DMG"
codesign --verify --verbose=2 "$DMG"

echo "Sending $DMG to Apple for notarization (waits for the result)"
xcrun notarytool submit "$DMG" \
  --apple-id "$APPLE_ID" \
  --password "$APPLE_PASSWORD" \
  --team-id "$APPLE_TEAM_ID" \
  --wait --timeout 30m

echo "Stapling the ticket"
xcrun stapler staple "$DMG"
xcrun stapler validate "$DMG"
spctl --assess --type open --context context:primary-signature --verbose=2 "$DMG"
