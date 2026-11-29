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
    ],
    extra: { eas: { projectId: EAS_PROJECT_ID } },
};

export default config;
