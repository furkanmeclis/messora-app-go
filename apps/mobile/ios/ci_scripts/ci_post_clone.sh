#!/bin/sh
# Xcode Cloud: runs after the clone, before Xcode resolves the workspace.
# The iOS project is generated (Continuous Native Generation), so this
# installs Node, generates apps/mobile/ios with `expo prebuild`, points the build
# at its EAS Update channel and installs the pods. docs/MOBILE.md "iOS".
#
# A release build (main or mobile) whose iOS fingerprint already shipped on
# its channel stops here: the GitHub workflow sends that commit as an OTA
# update instead. Set FORCE_NATIVE_BUILD=1 in the workflow's environment to
# build anyway.
set -eu

REPO="${CI_PRIMARY_REPOSITORY_PATH:?not running in Xcode Cloud}"
# shellcheck source=ios-binaries.sh
. "$REPO/apps/mobile/ios/ci_scripts/ios-binaries.sh"
APP="$REPO/apps/mobile"
NODE_FORMULA="node@24"

echo "› Node ($NODE_FORMULA)"
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1
brew install "$NODE_FORMULA" cocoapods
PATH="$(brew --prefix "$NODE_FORMULA")/bin:$PATH"
export PATH
node --version

cd "$APP"
npm ci --no-audit --no-fund

# The release fingerprint is taken before prebuild, exactly as CI computes
# it (apps/mobile/ios is ignored, so the project counts as managed).
mkdir -p .xcode-cloud
npx expo-updates fingerprint:generate --platform ios > .xcode-cloud/fingerprint.json
node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(".xcode-cloud/fingerprint.json","utf8")).hash)' > .xcode-cloud/fingerprint
FP="$(cat .xcode-cloud/fingerprint)"
echo "› iOS fingerprint $FP"

RELEASE_CHANNEL="$(release_channel)"
if [ -n "$RELEASE_CHANNEL" ] && [ -n "${EXPO_TOKEN:-}" ] && [ "${FORCE_NATIVE_BUILD:-}" != "1" ]; then
  case " $(ios_binaries "$RELEASE_CHANNEL") " in
    *" $FP "*)
      echo "error: a $RELEASE_CHANNEL binary with iOS fingerprint $FP already exists; this commit ships as an OTA update from GitHub, so no native build is needed (FORCE_NATIVE_BUILD=1 builds anyway)." >&2
      exit 1
      ;;
  esac
fi

echo "› expo prebuild"
npx expo prebuild --platform ios --no-install
# prebuild replaces ios/ and takes these scripts with it; Xcode Cloud still
# needs them after the archive.
git -C "$REPO" checkout -- apps/mobile/ios/ci_scripts

# mobile → preview, main → production (as the GitHub workflow publishes);
# pull request and other builds read preview.
CHANNEL="${RELEASE_CHANNEL:-preview}"
PLIST="$(find ios -name Expo.plist -not -path '*/Pods/*' | head -n 1)"
/usr/libexec/PlistBuddy -c "Delete :EXUpdatesRequestHeaders" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :EXUpdatesRequestHeaders dict" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :EXUpdatesRequestHeaders:expo-channel-name string $CHANNEL" "$PLIST"
echo "› EAS Update channel $CHANNEL"

echo "› pod install"
cd ios
pod install

# The bundle phase (react-native-xcode.sh) writes the composed Hermes source
# map when SOURCEMAP_FILE is set; ci_post_xcodebuild.sh uploads it to Messora
# for readable error reports. pod install rewrites .xcode.env.local, so this
# comes after it.
echo "export SOURCEMAP_FILE=\"$APP/.xcode-cloud/main.jsbundle.map\"" >> .xcode.env.local
echo "› source map goes to .xcode-cloud/main.jsbundle.map"
