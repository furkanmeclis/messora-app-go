#!/bin/sh
# Xcode Cloud: runs after xcodebuild. Registers the signed iOS binary and its
# fingerprint with EAS so the GitHub workflow can tell whether an OTA update
# reaches a matching binary (docs/MOBILE.md "Release flow"). Never fails the
# build: without EXPO_TOKEN, or for non-archive actions, it only says why.
set -u

if [ "${CI_XCODEBUILD_ACTION:-}" != "archive" ]; then
  echo "› not an archive (${CI_XCODEBUILD_ACTION:-none}); nothing to register"
  exit 0
fi
if [ -z "${EXPO_TOKEN:-}" ]; then
  echo "› EXPO_TOKEN is not set in Xcode Cloud; skipping the EAS registration"
  exit 0
fi
IPA="$(find "${CI_APP_STORE_SIGNED_APP_PATH:-/nonexistent}" -name '*.ipa' 2>/dev/null | head -n 1)"
if [ -z "$IPA" ]; then
  echo "› no signed .ipa (App Store Connect distribution not configured); skipping"
  exit 0
fi

APP="$CI_PRIMARY_REPOSITORY_PATH/mobile"
PATH="$(brew --prefix node@24)/bin:$PATH"
export PATH
cd "$APP" || exit 0
FP="$(cat .xcode-cloud/fingerprint 2>/dev/null || true)"
if [ -z "$FP" ]; then
  echo "› fingerprint missing (ci_post_clone.sh did not run?); skipping"
  exit 0
fi
echo "› registering $IPA with fingerprint $FP"
npx --yes eas-cli@27.11.0 upload --platform ios --build-path "$IPA" \
  --fingerprint "$FP" --non-interactive \
  || echo "› EAS registration failed; the next push will build again instead of an OTA"
exit 0
