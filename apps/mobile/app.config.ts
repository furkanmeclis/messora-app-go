import type { ExpoConfig } from 'expo/config';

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

const config: ExpoConfig = {
    name: 'Messora',
    slug: 'messora',
    owner: EAS_OWNER,
    // `messora://` links, and the bundle ID for Google's native sign-in
    // redirect (expo-auth-session: <applicationId>:/oauthredirect).
    scheme: ['messora', 'tech.messora.app'],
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
        config: { usesNonExemptEncryption: false },
    },
    android: {
        package: 'tech.messora.app',
        adaptiveIcon: {
            backgroundColor: BRAND_NIGHT,
            foregroundImage: './assets/images/adaptive-icon.png',
            monochromeImage: './assets/images/adaptive-icon-monochrome.png',
        },
        predictiveBackGestureEnabled: true,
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
                photosPermission:
                    'Messora attaches the photos and videos you choose to WhatsApp replies.',
                cameraPermission:
                    'Messora uses the camera to send photos and videos in conversations.',
                microphonePermission: MICROPHONE,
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
