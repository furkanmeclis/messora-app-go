#!/bin/sh
# Xcode Cloud: runs after xcodebuild. Uploads the signed iOS binary with its
# fingerprint to EAS and, for main and mobile, records the fingerprint on its
# channel (IOS_BINARY_FINGERPRINTS, see ios-binaries.sh) so the GitHub
# workflow sends later commits with the same fingerprint as OTA updates
# (docs/MOBILE.md "Release flow"). Never fails the build: without EXPO_TOKEN,
# or for non-archive actions, it only says why.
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

APP="$CI_PRIMARY_REPOSITORY_PATH/apps/mobile"
# shellcheck source=ios-binaries.sh
. "$APP/ios/ci_scripts/ios-binaries.sh"
PATH="$(brew --prefix node@24)/bin:$PATH"
export PATH
cd "$APP" || exit 0
FP="$(cat .xcode-cloud/fingerprint 2>/dev/null || true)"
if [ -z "$FP" ]; then
  echo "› fingerprint missing (ci_post_clone.sh did not run?); skipping"
  exit 0
fi
echo "› uploading $IPA to EAS with fingerprint $FP"
npx --yes "$EAS_CLI" upload --platform ios --build-path "$IPA" \
  --fingerprint "$FP" --non-interactive \
  || echo "› EAS upload failed (the binary is still recorded below)"

# Source map of the embedded bundle (SOURCEMAP_FILE, set by ci_post_clone.sh)
# for readable error reports; MESSORA_SOURCEMAP_TOKEN is a secret environment
# variable of the Xcode Cloud workflow. Never fails the build.
PLIST="$(find "${CI_ARCHIVE_PATH:-/nonexistent}/Products/Applications" -maxdepth 2 -name Info.plist 2>/dev/null | head -n 1)"
if [ -n "$PLIST" ]; then
  VERSION="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$PLIST" 2>/dev/null || true)"
  BUILD="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$PLIST" 2>/dev/null || true)"
  node scripts/upload-source-maps.mjs build --platform ios \
    --map .xcode-cloud/main.jsbundle.map --app-version "$VERSION" --build-number "$BUILD" \
    || echo "› source map upload failed"
else
  echo "› app Info.plist not found in the archive; source map not uploaded"
fi

CHANNEL="$(release_channel)"
if [ -z "$CHANNEL" ]; then
  echo "› ${CI_BRANCH:-this build} is not a release branch; fingerprint not recorded"
  exit 0
fi
echo "› recording fingerprint $FP on channel $CHANNEL"
record_ios_binary "$CHANNEL" "$FP" \
  || echo "› recording failed; the next push builds iOS again instead of an OTA"
exit 0
