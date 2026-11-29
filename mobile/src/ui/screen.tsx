import type { ReactNode } from 'react';
import { ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';

import { Text } from './text';

/**
 * A top-level screen: page background, safe areas, and a large title. The
 * bottom inset is left to the tab bar on phones.
 */
export function Screen({
    title,
    actions,
    children,
    scroll = true,
    contentContainerStyle,
}: {
    title?: string;
    actions?: ReactNode;
    children: ReactNode;
    scroll?: boolean;
    contentContainerStyle?: ScrollViewProps['contentContainerStyle'];
}) {
    const { colors, spacing } = useTheme();
    const insets = useSafeAreaInsets();
    const { navigation } = useLayout();
    const header = title ? (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
                paddingBottom: spacing.sm,
                gap: spacing.sm,
            }}
        >
            <Text variant="title" style={{ flex: 1 }} numberOfLines={1}>
                {title}
            </Text>
            {actions}
        </View>
    ) : null;
    const pad = {
        paddingLeft: navigation === 'tabs' ? insets.left : 0,
        paddingRight: insets.right,
    };
    return (
        <View
            style={[
                {
                    flex: 1,
                    backgroundColor: colors.background,
                    paddingTop: insets.top,
                },
                pad,
            ]}
        >
            {header}
            {scroll ? (
                <ScrollView
                    contentContainerStyle={[
                        { paddingBottom: spacing.xxl, flexGrow: 1 },
                        contentContainerStyle,
                    ]}
                    keyboardShouldPersistTaps="handled"
                >
                    {children}
                </ScrollView>
            ) : (
                <View style={{ flex: 1 }}>{children}</View>
            )}
        </View>
    );
}

/** A titled group of rows. */
export function Section({
    title,
    children,
}: {
    title?: string;
    children: ReactNode;
}) {
    const { colors, spacing, radius } = useTheme();
    return (
        <View
            style={{
                paddingHorizontal: spacing.lg,
                marginTop: spacing.lg,
                gap: spacing.sm,
            }}
        >
            {title ? (
                <Text
                    variant="overline"
                    color="textMuted"
                    style={{ paddingHorizontal: spacing.xs }}
                >
                    {title}
                </Text>
            ) : null}
            <View
                style={{
                    backgroundColor: colors.surface,
                    borderRadius: radius.xl,
                    borderColor: colors.border,
                    borderWidth: 1,
                    paddingVertical: spacing.xs,
                    overflow: 'hidden',
                }}
            >
                {children}
            </View>
        </View>
    );
}
