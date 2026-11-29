import '@testing-library/react-native/matchers';
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

jest.mock('@react-native-community/netinfo', () => ({
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(() => Promise.resolve({ isConnected: true })),
}));

jest.mock('expo-secure-store', () => {
    const store = new Map<string, string>();
    return {
        AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
        getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
        setItemAsync: jest.fn(async (k: string, v: string) => {
            store.set(k, v);
        }),
        deleteItemAsync: jest.fn(async (k: string) => {
            store.delete(k);
        }),
        __store: store,
    };
});

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
    NotificationFeedbackType: {
        Success: 'success',
        Warning: 'warning',
        Error: 'error',
    },
}));

// Reanimated needs its native module; a small stand-in covers what the app
// uses (layout animations become plain views).
jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    const anim = () => {
        const a = { duration: () => a, delay: () => a, reduceMotion: () => a };
        return a;
    };
    const createAnimatedComponent = (C: unknown) => C;
    return {
        __esModule: true,
        default: { View, createAnimatedComponent },
        createAnimatedComponent,
        useSharedValue: (v: unknown) => ({ value: v }),
        useAnimatedStyle: (fn: () => object) => fn(),
        withTiming: (v: unknown) => v,
        withRepeat: (v: unknown) => v,
        useReducedMotion: () => false,
        ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
        FadeInUp: anim(),
        FadeInDown: anim(),
        FadeOutDown: anim(),
    };
});
