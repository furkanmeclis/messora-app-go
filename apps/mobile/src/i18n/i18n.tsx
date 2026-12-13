import { useLocales } from 'expo-localization';
import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    type ReactNode,
} from 'react';

import {
    usePreferences,
    type LocalePreference,
} from '@/preferences/preferences';

import { deviceLocale, intlLocale, type Locale } from './config';
import { dictionaries } from './messages';
import { useSystemLanguageSync } from './system-language';
import { createTranslator, type Translate } from './translate';

type Ctx = { locale: Locale; t: Translate; intl: string };

const I18nContext = createContext<Ctx | null>(null);

/** The app's language: the in-app choice, else the device's. */
export function I18nProvider({ children }: { children: ReactNode }) {
    const { preferences, ready, setPreference } = usePreferences();
    // Live: Android reports a change made in its settings while the app runs.
    const system = useLocales();
    const setLocale = useCallback(
        (v: LocalePreference) => setPreference('locale', v),
        [setPreference],
    );
    useSystemLanguageSync({
        ready,
        preference: preferences.locale,
        system: system[0]?.languageCode?.toLowerCase() ?? null,
        setPreference: setLocale,
    });
    const locale: Locale =
        preferences.locale === 'system'
            ? deviceLocale(system)
            : preferences.locale;
    const value = useMemo(
        () => ({
            locale,
            t: createTranslator(dictionaries[locale], locale),
            intl: intlLocale(locale),
        }),
        [locale],
    );
    return (
        <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
    );
}

export function useI18n(): Ctx {
    const ctx = useContext(I18nContext);
    if (!ctx) throw new Error('useI18n outside I18nProvider');
    return ctx;
}

export function useT(): Translate {
    return useI18n().t;
}
