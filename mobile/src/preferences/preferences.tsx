import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';

import type { Locale } from '@/i18n/config';

export type ThemePreference = 'system' | 'light' | 'dark';
export type LocalePreference = 'system' | Locale;

export type Preferences = {
    theme: ThemePreference;
    locale: LocalePreference;
    haptics: boolean;
};

export const defaultPreferences: Preferences = {
    theme: 'system',
    locale: 'system',
    haptics: true,
};

const STORAGE_KEY = 'messora.preferences.v1';

/** Reads stored preferences, ignoring unknown or malformed values. */
export function parsePreferences(raw: string | null): Preferences {
    if (!raw) return defaultPreferences;
    try {
        const v = JSON.parse(raw) as Partial<
            Record<keyof Preferences, unknown>
        >;
        return {
            theme:
                v.theme === 'light' ||
                v.theme === 'dark' ||
                v.theme === 'system'
                    ? v.theme
                    : defaultPreferences.theme,
            locale:
                v.locale === 'en' || v.locale === 'tr' || v.locale === 'system'
                    ? v.locale
                    : defaultPreferences.locale,
            haptics:
                typeof v.haptics === 'boolean'
                    ? v.haptics
                    : defaultPreferences.haptics,
        };
    } catch {
        return defaultPreferences;
    }
}

type Ctx = {
    preferences: Preferences;
    ready: boolean;
    setPreference: <K extends keyof Preferences>(
        key: K,
        value: Preferences[K],
    ) => void;
};

const PreferencesContext = createContext<Ctx | null>(null);

export function PreferencesProvider({
    children,
    initial,
}: {
    children: ReactNode;
    /** Skips storage (tests). */
    initial?: Preferences;
}) {
    const [preferences, setPreferences] = useState<Preferences>(
        initial ?? defaultPreferences,
    );
    const [ready, setReady] = useState(Boolean(initial));

    useEffect(() => {
        if (initial) return;
        let alive = true;
        AsyncStorage.getItem(STORAGE_KEY)
            .then((raw) => {
                if (alive) setPreferences(parsePreferences(raw));
            })
            .catch(() => undefined)
            .finally(() => {
                if (alive) setReady(true);
            });
        return () => {
            alive = false;
        };
    }, [initial]);

    const setPreference = useCallback<Ctx['setPreference']>((key, value) => {
        setPreferences((prev) => {
            const next = { ...prev, [key]: value };
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(
                () => undefined,
            );
            return next;
        });
    }, []);

    const value = useMemo(
        () => ({ preferences, ready, setPreference }),
        [preferences, ready, setPreference],
    );
    return (
        <PreferencesContext.Provider value={value}>
            {children}
        </PreferencesContext.Provider>
    );
}

export function usePreferences(): Ctx {
    const ctx = useContext(PreferencesContext);
    if (!ctx) throw new Error('usePreferences outside PreferencesProvider');
    return ctx;
}
