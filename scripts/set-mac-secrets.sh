#!/usr/bin/env bash
# Puts the Mac release secrets into GitHub Actions (ccumgol/pdfiner).
# Run it yourself in a terminal: every secret is typed or piped straight into
# `gh secret set`, so nothing is printed or saved anywhere else.
#
#   bash scripts/set-mac-secrets.sh ~/Desktop/DeveloperID.p12
#
# APPLE_SIGNING_IDENTITY and APPLE_TEAM_ID are not secret and are set already.
set -euo pipefail

P12="${1:-}"
KEY="$HOME/.tauri/pdfiner-updater.key"

if [[ -z "$P12" || ! -f "$P12" ]]; then
  echo "Usage: bash scripts/set-mac-secrets.sh <path to the exported .p12>" >&2
  exit 1
fi
if [[ ! -f "$KEY" ]]; then
  echo "Updater key not found at $KEY" >&2
  exit 1
fi

echo "1/6 APPLE_CERTIFICATE (from $P12)"
base64 -i "$P12" | gh secret set APPLE_CERTIFICATE

echo "2/6 APPLE_CERTIFICATE_PASSWORD: the password you chose when exporting the .p12"
gh secret set APPLE_CERTIFICATE_PASSWORD

echo "3/6 APPLE_ID: your Apple Account email"
gh secret set APPLE_ID

echo "4/6 APPLE_PASSWORD: the app-specific password from account.apple.com"
gh secret set APPLE_PASSWORD

echo "5/6 TAURI_SIGNING_PRIVATE_KEY (from $KEY)"
gh secret set TAURI_SIGNING_PRIVATE_KEY < "$KEY"

echo "6/6 TAURI_SIGNING_PRIVATE_KEY_PASSWORD: the password from the first 'signer generate' run"
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD

echo "Done. Secrets now set:"
gh secret list
