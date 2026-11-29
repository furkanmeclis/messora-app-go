#!/bin/sh
# Xcode Cloud: runs after the clone, before Xcode resolves the workspace.
# The iOS project is generated (Continuous Native Generation), so this
# installs Node, generates mobile/ios with `expo prebuild`, points the build
# at its EAS Update channel and installs the pods. docs/MOBILE.md "iOS".
set -eu

REPO="${CI_PRIMARY_REPOSITORY_PATH:?not running in Xcode Cloud}"
APP="$REPO/mobile"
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
# it (mobile/ios is ignored, so the project counts as managed).
mkdir -p .xcode-cloud
npx expo-updates fingerprint:generate --platform ios > .xcode-cloud/fingerprint.json
node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(".xcode-cloud/fingerprint.json","utf8")).hash)' > .xcode-cloud/fingerprint
echo "› iOS fingerprint $(cat .xcode-cloud/fingerprint)"

echo "› expo prebuild"
npx expo prebuild --platform ios --no-install

# mobile → preview, main → production (as the GitHub workflow publishes).
case "${CI_BRANCH:-}" in
  main) CHANNEL=production ;;
  *) CHANNEL=preview ;;
esac
PLIST="$(find ios -name Expo.plist -not -path '*/Pods/*' | head -n 1)"
/usr/libexec/PlistBuddy -c "Delete :EXUpdatesRequestHeaders" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :EXUpdatesRequestHeaders dict" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :EXUpdatesRequestHeaders:expo-channel-name string $CHANNEL" "$PLIST"
echo "› EAS Update channel $CHANNEL"

echo "› pod install"
cd ios
pod install
