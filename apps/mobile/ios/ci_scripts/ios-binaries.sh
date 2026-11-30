# Sourced by ci_post_clone.sh and ci_post_xcodebuild.sh (POSIX sh).
#
# `eas upload` cannot attach a channel to a binary, so the fingerprints of the
# iOS binaries Xcode Cloud has shipped are kept per channel in the EAS
# variable IOS_BINARY_FINGERPRINTS (plaintext, environment = channel). The
# GitHub workflow reads the same variable to choose OTA vs native build, and
# ci_post_clone.sh reads it to stop builds whose fingerprint already shipped.
# docs/MOBILE.md "Release flow".

EAS_CLI="eas-cli@27.11.0"
IOS_BINARIES_VAR="IOS_BINARY_FINGERPRINTS"
# Older fingerprints only matter while their binaries are still installed.
IOS_BINARIES_KEEP=30

# The release channel of this Xcode Cloud build: main → production,
# mobile → preview, anything else (pull requests, other branches) → none.
release_channel() {
  if [ -n "${CI_PULL_REQUEST_NUMBER:-}" ]; then
    return 0
  fi
  case "${CI_BRANCH:-}" in
    main) echo production ;;
    mobile) echo preview ;;
  esac
}

# Prints the recorded fingerprints of $1 (a channel), space separated.
# Empty when the variable does not exist yet. Run from apps/mobile/.
ios_binaries() {
  npx --yes "$EAS_CLI" env:get --variable-environment "$1" \
    --variable-name "$IOS_BINARIES_VAR" --scope project --format short \
    --non-interactive 2>/dev/null |
    sed -n "s/^.*$IOS_BINARIES_VAR=//p" | tr ',' ' '
}

# Adds fingerprint $2 to channel $1 (newest last, at most IOS_BINARIES_KEEP).
record_ios_binary() {
  list="$( (ios_binaries "$1" | tr ' ' '\n' | grep -vx -e '' -e "$2"; echo "$2") |
    tail -n "$IOS_BINARIES_KEEP" | paste -sd ' ' -)"
  npx --yes "$EAS_CLI" env:set --name "$IOS_BINARIES_VAR" --value "$list" \
    --environment "$1" --visibility plaintext --scope project --non-interactive
}
