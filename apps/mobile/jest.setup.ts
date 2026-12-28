import '@testing-library/react-native/matchers';
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

// The first render of a whole screen can take over 5 s on a busy CI runner.
jest.setTimeout(20_000);

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

// Gesture handler's own test doubles (GestureDetector, gestures).
require('react-native-gesture-handler/jestSetup');

// Swipeable rows (list cells, swipe to reply) need the worklets runtime;
// in tests they render their content only.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
    const { createElement, forwardRef } = jest.requireActual('react');
    const { View } = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: forwardRef(
            ({ children }: { children: unknown }, _ref: unknown) =>
                createElement(View, null, children),
        ),
    };
});

// Keyboard controller ships a mock: the chat scroll view becomes a plain
// ScrollView and the sticky composer a View.
jest.mock('react-native-keyboard-controller', () =>
    require('react-native-keyboard-controller/jest'),
);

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
    // A shared value as the app uses it: read by `value`, written by `set`.
    const shared = (value: unknown) => ({
        value,
        get() {
            return this.value;
        },
        set(next: unknown) {
            this.value = typeof next === 'function' ? next(this.value) : next;
        },
    });
    return {
        __esModule: true,
        default: { View, createAnimatedComponent },
        createAnimatedComponent,
        useSharedValue: (v: unknown) =>
            require('react').useState(() => shared(v))[0],
        useAnimatedStyle: (fn: () => object) => fn(),
        withTiming: (v: unknown) => v,
        withSpring: (v: unknown) => v,
        // Used by gesture handler's detector and swipeable rows.
        useEvent: () => () => undefined,
        useHandler: () => ({ context: {}, doDependenciesDiffer: false }),
        useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
        useAnimatedRef: () => ({ current: null }),
        useAnimatedReaction: () => undefined,
        makeMutable: (v: unknown) => ({ value: v }),
        isSharedValue: () => false,
        runOnJS: (fn: (...a: unknown[]) => unknown) => fn,
        runOnUI: (fn: (...a: unknown[]) => unknown) => fn,
        interpolate: () => 0,
        Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend' },
        withRepeat: (v: unknown) => v,
        withSequence: (...v: unknown[]) => v[v.length - 1],
        useAnimatedProps: (fn: () => object) => fn(),
        cancelAnimation: () => undefined,
        interpolateColor: (_v: unknown, _i: unknown, out: string[]) => out[0],
        // Every easing is a function of t; the shapes do not matter here.
        Easing: new Proxy(
            {},
            {
                get: () => () => (t: number) => t,
            },
        ),
        useReducedMotion: () => false,
        ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
        FadeInUp: anim(),
        FadeInDown: anim(),
        FadeOutDown: anim(),
    };
});

jest.mock('react-native-worklets', () => ({
    scheduleOnRN: (fn: (...a: unknown[]) => unknown, ...args: unknown[]) =>
        fn(...args),
    scheduleOnUI: (fn: (...a: unknown[]) => unknown, ...args: unknown[]) =>
        fn(...args),
}));

jest.mock('expo-crypto', () => {
    let n = 0;
    return {
        randomUUID: () =>
            `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    };
});

jest.mock('expo-local-authentication', () => ({
    hasHardwareAsync: jest.fn(async () => true),
    isEnrolledAsync: jest.fn(async () => true),
    supportedAuthenticationTypesAsync: jest.fn(async () => [2]),
    authenticateAsync: jest.fn(async () => ({ success: true })),
    AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
}));

// The gallery: adding a file works and permission is given.
jest.mock('expo-media-library', () => ({
    requestPermissionsAsync: jest.fn(async () => ({
        granted: true,
        canAskAgain: true,
    })),
    Asset: { create: jest.fn(async () => ({ id: 'asset-1' })) },
}));

jest.mock('expo-notifications', () => ({
    setNotificationHandler: jest.fn(),
    setNotificationChannelAsync: jest.fn(async () => null),
    getPermissionsAsync: jest.fn(async () => ({
        granted: false,
        canAskAgain: true,
    })),
    requestPermissionsAsync: jest.fn(async () => ({
        granted: true,
        canAskAgain: true,
    })),
    getExpoPushTokenAsync: jest.fn(async () => ({
        data: 'ExponentPushToken[test]',
    })),
    useLastNotificationResponse: jest.fn(() => null),
    AndroidImportance: { HIGH: 4, DEFAULT: 3 },
    AndroidNotificationVisibility: { PRIVATE: 0, PUBLIC: 1 },
}));

jest.mock('centrifuge', () => {
    class Centrifuge {
        state = 'disconnected';
        on() {
            return this;
        }
        connect() {}
        disconnect() {}
        newSubscription() {
            return { on() {}, subscribe() {}, unsubscribe() {} };
        }
        getSubscription() {
            return null;
        }
        removeSubscription() {}
        subscriptions() {
            return {};
        }
    }
    class UnauthorizedError extends Error {}
    return { Centrifuge, UnauthorizedError };
});

jest.mock('expo-file-system', () => {
    class File {
        uri: string;
        exists = true;
        size = 10;
        constructor(...parts: unknown[]) {
            this.uri = parts
                .map((p) => (typeof p === 'string' ? p : (p as File).uri))
                .join('/');
        }
        copy() {}
        create() {}
        write() {}
        delete() {}
        upload = jest.fn(async () => ({
            status: 201,
            body: JSON.stringify({ data: { id: 'media-1' } }),
            headers: {},
        }));
        static downloadFileAsync = jest.fn();
    }
    class Directory extends File {}
    return {
        File,
        Directory,
        Paths: {
            document: new Directory('file:///doc'),
            cache: new Directory('file:///cache'),
        },
        UploadType: { BINARY_CONTENT: 0, MULTIPART: 1 },
    };
});

// Home-screen widgets (src/widgets): no widget extension in tests.
jest.mock('expo-widgets', () => ({
    createWidget: jest.fn(() => ({
        reload: jest.fn(),
        updateTimeline: jest.fn(),
        updateSnapshot: jest.fn(),
        getTimeline: jest.fn(async () => []),
        setConfigurationParameterEnum: jest.fn(),
    })),
    addUserInteractionListener: jest.fn(() => ({ remove: jest.fn() })),
    widgetsDirectory: 'file:///group/widgets',
}));

jest.mock('expo-task-manager', () => ({
    defineTask: jest.fn(),
    isTaskRegisteredAsync: jest.fn(async () => false),
    unregisterTaskAsync: jest.fn(async () => undefined),
}));

// The passkey sheet is the system's: supported, and closed by the person
// unless a test answers for it.
jest.mock('react-native-passkey', () => ({
    Passkey: {
        isSupported: jest.fn(() => true),
        create: jest.fn(() => Promise.reject({ error: 'UserCancelled' })),
        get: jest.fn(() => Promise.reject({ error: 'UserCancelled' })),
    },
}));
