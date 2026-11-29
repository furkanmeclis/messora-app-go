import { useRouter, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { Text } from '@/ui';
import type { Workspace } from '@/workspace/workspaces';

/** Content column: full width on phones, at most 720 dp on tablets. */
export function useContentStyle(): ViewStyle {
    const { size } = useLayout();
    return {
        width: '100%',
        maxWidth: size === 'compact' ? undefined : 720,
        alignSelf: 'center',
    };
}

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

/** A read-only "label — value" row inside a Section. */
export function InfoRow({
    label,
    value,
    trailing,
    testID,
}: {
    label: string;
    value: string;
    trailing?: ReactNode;
    testID?: string;
}) {
    const { spacing } = useTheme();
    return (
        <View
            testID={testID}
            accessible
            accessibilityLabel={`${label}: ${value}`}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 52,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
            }}
        >
            <Text color="textMuted" style={{ flex: 1 }}>
                {label}
            </Text>
            <Text
                variant="bodyStrong"
                style={{ flexShrink: 1, textAlign: 'right' }}
                selectable
            >
                {value}
            </Text>
            {trailing}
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
