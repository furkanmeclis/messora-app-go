// Native fingerprint (runtime version) settings. Only what changes the native
// binary may count: an npm script, an ignore file, the app version string or
// `extra` (shipped inside every update's manifest) must not force a build.
// https://docs.expo.dev/versions/latest/sdk/fingerprint/
/** @type {import('@expo/fingerprint').Config} */
const config = {
    // Xcode Cloud's scripts are committed under ios/ (where Xcode Cloud looks
    // for them); they do not change the binary.
    ignorePaths: ['ios/ci_scripts', 'ios/ci_scripts/**', '.xcode-cloud/**'],
    sourceSkips: [
        'PackageJsonScriptsAll',
        'GitIgnore',
        'ExpoConfigVersions',
        'ExpoConfigExtraSection',
    ],
};

module.exports = config;
