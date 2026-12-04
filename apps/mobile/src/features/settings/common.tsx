import { Stack, useRouter, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { Locale } from '@/i18n/config';
import { FormItem } from '@/ui/kit';
import type { Workspace } from '@/workspace/workspaces';

/** Back to the previous screen, or to `fallback` after a deep link. */
export function useBack(fallback: Href = '/settings') {
    const router = useRouter();
    return () =>
        router.canGoBack() ? router.back() : router.replace(fallback);
}

/** Opens a page of the workspace's web panel in the in-app browser. */
export function openWeb(ws: Pick<Workspace, 'origin'>, path: string) {
    return WebBrowser.openBrowserAsync(
        `${ws.origin.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`,
    );
}

/**
 * The privacy policy on the website in the reader's language: Turkish at
 * the root, the others under their code (the panel's `legalLinks`).
 */
export function privacyPolicyUrl(locale: Locale): string {
    const base = 'https://messora.tech';
    return `${locale === 'tr' ? base : `${base}/${locale}`}/legal/privacy-policy`;
}

/** A read-only "label — value" row inside a `FormSection`. */
export function InfoRow({
    label,
    value,
    testID,
}: {
    label: string;
    value: string;
    testID?: string;
}) {
    return <FormItem testID={testID} title={label} trailing={value} />;
}

/**
 * A settings screen: its native header title (and header buttons) and the
 * body, usually a `Form`.
 */
export function SettingsPage({
    title,
    headerRight,
    large,
    children,
    testID,
}: {
    title: string;
    headerRight?: () => ReactNode;
    /** A large title (the settings home on iOS). */
    large?: boolean;
    children: ReactNode;
    testID?: string;
}) {
    return (
        <View testID={testID} style={{ flex: 1 }}>
            <Stack.Screen
                options={{ title, headerLargeTitle: large, headerRight }}
            />
            {children}
        </View>
    );
}

/** Shortens a browser's user agent ("Chrome on macOS"). */
export function describeUserAgent(
    ua: string | null | undefined,
): string | null {
    if (!ua) return null;
    const browser = /Edg\//.test(ua)
        ? 'Edge'
        : /OPR\//.test(ua)
          ? 'Opera'
          : /Firefox\//.test(ua)
            ? 'Firefox'
            : /Chrome\//.test(ua)
              ? 'Chrome'
              : /Safari\//.test(ua)
                ? 'Safari'
                : null;
    const os = /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Android/.test(ua)
          ? 'Android'
          : /Mac OS X/.test(ua)
            ? 'macOS'
            : /Windows/.test(ua)
              ? 'Windows'
              : /Linux/.test(ua)
                ? 'Linux'
                : null;
    if (browser && os) return `${browser} · ${os}`;
    return browser ?? os;
}
