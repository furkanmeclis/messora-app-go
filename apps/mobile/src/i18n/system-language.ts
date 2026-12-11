import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';

import { messoraNative } from '../../modules/messora-native';

import type { LocalePreference } from '@/preferences/preferences';

import { isLocale, type Locale } from './config';

/** The system's language for the app as last seen at a start. */
const LAST_SYSTEM_KEY = 'messora.i18n.lastSystemLocale';

/**
 * What to do with the in-app choice when the app starts with the system's
 * per-app language (iOS Settings › Messora › Language, Android 13+
 * Settings › Apps › Messora › Language). Pure, for tests.
 *
 * - The system language changed since the last start while the app had an
 *   explicit choice: the person changed it in the system settings, so the
 *   app follows the system again ('system').
 * - Otherwise the choice stays.
 */
export function reconcileLocale({
    preference,
    system,
    lastSystem,
}: {
    preference: LocalePreference;
    /** The system's first language for the app (a code, maybe unsupported). */
    system: string | null;
    lastSystem: string | null;
}): LocalePreference {
    if (preference === 'system' || !system || !lastSystem) return preference;
    if (system === lastSystem || system === preference) return preference;
    return 'system';
}

/** The language the system should list for the app for an in-app choice. */
export function systemTagFor(preference: LocalePreference): Locale | null {
    return isLocale(preference) ? preference : null;
}

/**
 * Keeps the in-app language and the system's per-app language the same:
 * a change in the system settings wins at the next start, and a choice in
 * the app is written to the system (it shows in the system settings, and
 * system UI such as Apple's sheets follow it from the next start).
 */
export function useSystemLanguageSync({
    ready,
    preference,
    system,
    setPreference,
}: {
    ready: boolean;
    preference: LocalePreference;
    system: string | null;
    setPreference: (value: LocalePreference) => void;
}) {
    const [reconciled, setReconciled] = useState(false);
    // The choice the system already has: only later changes made in the
    // app are written (writing "system" at every start would erase a
    // language picked in the system settings on iOS).
    const written = useRef<LocalePreference | null>(null);

    useEffect(() => {
        if (!ready || reconciled) return;
        let alive = true;
        void AsyncStorage.getItem(LAST_SYSTEM_KEY)
            .catch(() => null)
            .then((lastSystem) => {
                if (!alive) return;
                const next = reconcileLocale({
                    preference,
                    system,
                    lastSystem,
                });
                written.current = next;
                if (next !== preference) setPreference(next);
                if (system)
                    void AsyncStorage.setItem(LAST_SYSTEM_KEY, system).catch(
                        () => undefined,
                    );
                setReconciled(true);
            });
        return () => {
            alive = false;
        };
    }, [ready, reconciled, preference, system, setPreference]);

    useEffect(() => {
        if (!reconciled || written.current === preference) return;
        written.current = preference;
        const tag = systemTagFor(preference);
        try {
            messoraNative?.setAppLanguage(tag);
        } catch {
            // Older system: the app keeps its own choice only.
        }
        // From now on the system reports this choice; it is not a change
        // made in the system settings.
        if (tag)
            void AsyncStorage.setItem(LAST_SYSTEM_KEY, tag).catch(
                () => undefined,
            );
    }, [reconciled, preference]);
}
