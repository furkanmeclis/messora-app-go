import type { ExpoConfig } from 'expo/config';

import appLinks from './src/navigation/app-links.json';

/**
 * Messora mobile app config. Keep it free of anything that differs between
 * machines or CI runs: it is part of the native fingerprint (the runtime
 * version), and an unstable value would force a native build every time.
 *
 * The EAS project lives in the `messora` organisation (not a secret).
 */
const EAS_OWNER = 'messora';
const EAS_PROJECT_ID = '13c1f783-8eec-4d66-86df-127cc61247b0';

const BRAND_NIGHT = '#0B1220';
const BRAND_FOG = '#F4F6FB';

// One text for both plugins that ask for the microphone (iOS keeps one).
const MICROPHONE =
    'Messora records the voice messages and videos you send in conversations.';

// The same for the photo library (the picker and the gallery plugin).
const PHOTOS =
    'Messora attaches the photos and videos you choose to WhatsApp replies.';

// Universal links and App Links (docs/DEEP_LINKS.md): the shared app host
// only, and on Android only the paths of the allow-list the panel's
// apple-app-site-association is built from. A constant: it is part of the
// native fingerprint. src/navigation/app-links.ts names the same host.
const APP_LINK_HOST = 'app.messora.tech';

const appLinkData = [
    ...appLinks.exact.map((path) => ({
        scheme: 'https',
        host: APP_LINK_HOST,
        path,
    })),
    ...[...appLinks.prefixes, ...appLinks.tokens].map((pathPrefix) => ({
        scheme: 'https',
        host: APP_LINK_HOST,
        pathPrefix,
    })),
];

const config: ExpoConfig = {
    name: 'Messora',
    slug: 'messora',
    owner: EAS_OWNER,
    scheme: 'messora',
    version: '0.1.0',
    orientation: 'default',
    userInterfaceStyle: 'automatic',
    icon: './assets/images/icon.png',
    backgroundColor: BRAND_FOG,
    runtimeVersion: { policy: 'fingerprint' },
    updates: {
        url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
        checkAutomatically: 'ON_LOAD',
        fallbackToCacheTimeout: 0,
    },
    ios: {
        bundleIdentifier: 'tech.messora.app',
        supportsTablet: true,
        usesAppleSignIn: true,
        associatedDomains: [`applinks:${APP_LINK_HOST}`],
        config: { usesNonExemptEncryption: false },
        infoPlist: {
            // The App Store lists the languages from this key. Keep it the
            // same as the locales in src/i18n/config.ts.
            CFBundleLocalizations: ['en', 'tr', 'de', 'fr', 'it', 'es'],
        },
    },
    android: {
        package: 'tech.messora.app',
        // Firebase Cloud Messaging (push). The file is not committed: EAS
        // builds get it from the EAS file variable GOOGLE_SERVICES_JSON (an
        // absolute path on the build server), CI and local builds copy it to
        // ./google-services.json (git-ignored). The fingerprint hashes only
        // the file's contents, so the differing path changes nothing there.
        // The key that sends push is in the Expo credentials (docs/MOBILE.md).
        googleServicesFile:
            process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
        adaptiveIcon: {
            backgroundColor: BRAND_NIGHT,
            foregroundImage: './assets/images/adaptive-icon.png',
            monochromeImage: './assets/images/adaptive-icon-monochrome.png',
        },
        predictiveBackGestureEnabled: true,
        // Verified at install against
        // https://app.messora.tech/.well-known/assetlinks.json.
        intentFilters: [
            {
                action: 'VIEW',
                autoVerify: true,
                category: ['BROWSABLE', 'DEFAULT'],
                data: appLinkData,
            },
        ],
        // expo-media-library declares read access to the gallery. Messora
        // only adds files to it and picks them with the system picker, and
        // Google Play allows broad gallery access to gallery apps only.
        blockedPermissions: [
            'android.permission.READ_MEDIA_IMAGES',
            'android.permission.READ_MEDIA_VIDEO',
            'android.permission.READ_MEDIA_AUDIO',
            'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
            'android.permission.ACCESS_MEDIA_LOCATION',
        ],
    },
    plugins: [
        'expo-router',
        [
            'expo-splash-screen',
            {
                image: './assets/images/splash-icon.png',
                imageWidth: 120,
                backgroundColor: BRAND_FOG,
                dark: {
                    image: './assets/images/splash-icon.png',
                    backgroundColor: BRAND_NIGHT,
                },
            },
        ],
        'expo-secure-store',
        'expo-localization',
        'expo-font',
        'expo-image',
        'expo-status-bar',
        'expo-web-browser',
        'expo-apple-authentication',
        'expo-sharing',
        'expo-video',
        [
            'expo-local-authentication',
            {
                faceIDPermission:
                    'Messora uses Face ID to unlock the app when you turn on app lock.',
            },
        ],
        [
            'expo-notifications',
            {
                icon: './assets/images/adaptive-icon-monochrome.png',
                color: '#4B4AD6',
                defaultChannel: 'notifications',
            },
        ],
        [
            'expo-image-picker',
            {
                photosPermission: PHOTOS,
                cameraPermission:
                    'Messora uses the camera to send photos and videos in conversations.',
                microphonePermission: MICROPHONE,
            },
        ],
        // "Save to gallery" in conversations: adds files, never reads.
        [
            'expo-media-library',
            {
                photosPermission: PHOTOS,
                savePhotosPermission:
                    'Messora saves the photos and videos you choose from conversations to your gallery.',
                granularPermissions: [],
            },
        ],
        // Voice messages: hold the mic in the chat's composer to record.
        [
            'expo-audio',
            {
                microphonePermission: MICROPHONE,
            },
        ],
    ],
    extra: { eas: { projectId: EAS_PROJECT_ID } },
};

export default config;
