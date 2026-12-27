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

// Keep the same as the locales in src/i18n/config.ts.
const APP_LOCALES = ['en', 'tr', 'de', 'fr', 'it', 'es'];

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

// Passkeys (docs/SIGN_IN.md) belong to the base domain, the server's RP ID.
// Android needs nothing here: it reads the domain's assetlinks.json.
const PASSKEY_DOMAIN = 'messora.tech';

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
    version: '1.0.3',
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
        associatedDomains: [
            `applinks:${APP_LINK_HOST}`,
            `webcredentials:${PASSKEY_DOMAIN}`,
        ],
        // Resizable windows: iPad multitasking, the iPad app on a Mac and the
        // iPhone Duo's postures (closed, half open, open) all lay out from
        // the window size, never a fixed screen (docs/MOBILE.md).
        requireFullScreen: false,
        config: { usesNonExemptEncryption: false },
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
                // The launch animation's first frame (src/ui/animated-splash.tsx):
                // only the mint dot of the mark, in the mark's 64-unit box at 8×.
                image: './assets/images/splash-dot.png',
                imageWidth: 120,
                backgroundColor: BRAND_FOG,
                dark: {
                    image: './assets/images/splash-dot.png',
                    backgroundColor: BRAND_NIGHT,
                },
            },
        ],
        'expo-secure-store',
        [
            'expo-localization',
            {
                // The app's languages (src/i18n/config.ts): iOS lists them as
                // CFBundleLocalizations (the App Store and Settings › Messora ›
                // Language read it), Android as its localeConfig (Settings ›
                // Apps › Messora › Language, Android 13+). The app follows the
                // choice made there and writes its own choice back
                // (src/i18n/system-language.ts).
                supportedLocales: APP_LOCALES,
                // A language change from the system settings reaches the
                // running app instead of restarting the activity.
                allowDynamicLocaleChangesAndroid: true,
            },
        ],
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
                // Silent `widget_refresh` pushes wake the app to refresh the
                // home-screen widgets (src/widgets/background.ts).
                enableBackgroundRemoteNotifications: true,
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
        // Home-screen and Lock Screen widgets (src/widgets). The app writes
        // their data into the App Group; the gallery names stay English
        // (the plugin cannot localise them).
        [
            'expo-widgets',
            {
                bundleIdentifier: 'tech.messora.app.widgets',
                groupIdentifier: 'group.tech.messora.app',
                enableAndroid: true,
                widgets: [
                    {
                        name: 'MessoraInbox',
                        displayName: 'Inbox',
                        description:
                            'Unread and waiting conversations, and who wrote last.',
                        ios: {
                            supportedFamilies: [
                                'systemSmall',
                                'systemMedium',
                                'systemLarge',
                            ],
                            initialLayout: './src/widgets/inbox-widget.ios.tsx',
                        },
                        android: {
                            targetCellWidth: 4,
                            targetCellHeight: 2,
                            minWidth: 250,
                            minHeight: 110,
                            resizeMode: 'both',
                            initialLayout:
                                './src/widgets/inbox-widget.android.tsx',
                        },
                    },
                    {
                        name: 'MessoraCampaign',
                        displayName: 'Campaign',
                        description: 'How your latest campaign is doing.',
                        ios: {
                            supportedFamilies: ['systemSmall', 'systemMedium'],
                            initialLayout:
                                './src/widgets/campaign-widget.ios.tsx',
                        },
                        android: {
                            targetCellWidth: 4,
                            targetCellHeight: 2,
                            minWidth: 250,
                            minHeight: 110,
                            resizeMode: 'both',
                            initialLayout:
                                './src/widgets/campaign-widget.android.tsx',
                        },
                    },
                    {
                        name: 'MessoraGlance',
                        displayName: 'Inbox at a glance',
                        description: 'Unread conversations on the Lock Screen.',
                        ios: {
                            supportedFamilies: [
                                'accessoryCircular',
                                'accessoryRectangular',
                                'accessoryInline',
                            ],
                            initialLayout:
                                './src/widgets/glance-widget.ios.tsx',
                        },
                        android: null,
                    },
                ],
            },
        ],
    ],
    extra: { eas: { projectId: EAS_PROJECT_ID } },
};

export default config;
