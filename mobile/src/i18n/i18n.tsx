import { getLocales } from 'expo-localization';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { usePreferences } from '@/preferences/preferences';

import { deviceLocale, intlLocale, type Locale } from './config';
import { dictionaries } from './messages';
import { createTranslator, type Translate } from './translate';

type Ctx = { locale: Locale; t: Translate; intl: string };

const I18nContext = createContext<Ctx | null>(null);

/** The app's language: the in-app choice, else the device's. */
export function I18nProvider({ children }: { children: ReactNode }) {
    const { preferences } = usePreferences();
    const locale: Locale =
        preferences.locale === 'system'
            ? deviceLocale(getLocales())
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
