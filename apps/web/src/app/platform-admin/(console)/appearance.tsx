'use client';

import { useSyncExternalStore, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { Locale } from '@/i18n/config';
import { setAdminLocaleAction } from '../admin-actions';

/** The colour schemes of the panel, in the order the choices show them. */
export const THEMES = [
    { value: 'light', label: 'admin.shell.light', icon: Sun },
    { value: 'dark', label: 'admin.shell.dark', icon: Moon },
    { value: 'system', label: 'admin.shell.system', icon: Monitor },
] as const;
export type AdminTheme = (typeof THEMES)[number]['value'];

const noSubscription = () => () => {};

/** The chosen colour scheme; undefined until the browser knows it. */
export function useAdminTheme() {
    const { theme, setTheme } = useTheme();
    // The server does not know the stored theme: the first render shows no
    // choice, or the whole page would be rendered again in the browser.
    const hydrated = useSyncExternalStore(
        noSubscription,
        () => true,
        () => false,
    );
    return {
        theme: hydrated ? ((theme ?? 'system') as AdminTheme) : undefined,
        setTheme: (v: AdminTheme) => setTheme(v),
    };
}

/** Switches the panel's language (kept in this browser). */
export function useAdminLocale() {
    const router = useRouter();
    const [pending, start] = useTransition();
    return {
        pending,
        setLocale: (l: Locale) =>
            start(async () => {
                await setAdminLocaleAction(l);
                router.refresh();
            }),
    };
}
