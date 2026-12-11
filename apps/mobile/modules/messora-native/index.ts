import { requireOptionalNativeModule } from 'expo';

/** A crash or ANR the native side recorded (see the module's sources). */
export type NativeCrashReport = {
    kind: 'native_crash' | 'anr';
    name: string;
    message?: string;
    stack?: string;
    occurred_at: string;
    build_number?: string;
    os_version?: string;
    device_model?: string;
};

type MessoraNative = {
    takeNativeCrashReports(): Promise<NativeCrashReport[]>;
    setAppLanguage(tag: string | null): void;
};

/** Null in Expo Go, on the web and in tests: every caller copes without it. */
export const messoraNative =
    requireOptionalNativeModule<MessoraNative>('MessoraNative');
