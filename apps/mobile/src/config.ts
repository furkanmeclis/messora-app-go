/**
 * Build-time settings, read from EXPO_PUBLIC_* variables (inlined into the
 * JS bundle by Metro, so changing them ships as an OTA update and never
 * touches the native fingerprint).
 *
 * - EXPO_PUBLIC_MESSORA_HOST: the shared app host the sign-in suggests
 *   (default app.messora.tech; a staging build can point elsewhere).
 * - EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID, EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID:
 *   Google's OAuth client IDs of the app. Without the one for the running
 *   platform the Google button stays hidden.
 */

const env = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

export const config = {
    defaultHost:
        env(process.env.EXPO_PUBLIC_MESSORA_HOST) ?? 'app.messora.tech',
    google: {
        androidClientId: env(process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID),
        iosClientId: env(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID),
    },
};
