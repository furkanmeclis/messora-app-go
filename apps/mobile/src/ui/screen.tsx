import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { usePushedModule } from '@/navigation/stack-layout';

import { IconButton } from './controls';
import { Text } from './text';

/**
 * A top-level screen: page background, safe areas, and a large title. The
 * bottom inset is left to the tab bar on phones. Modules pushed from the
 * More tab get a back button.
 */
export function Screen({
    title,
    subtitle,
    actions,
    onBack: onBackProp,
    children,
    scroll = true,
    contentContainerStyle,
    testID,
}: {
    title?: string;
    subtitle?: string;
    actions?: ReactNode;
    /** Shows a back button (pushed screens). */
    onBack?: () => void;
    children: ReactNode;
    scroll?: boolean;
    contentContainerStyle?: ScrollViewProps['contentContainerStyle'];
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const t = useT();
    const insets = useSafeAreaInsets();
    const { navigation } = useLayout();
    // A module's first screen pushed from the More tab goes back to it.
    const pushed = usePushedModule();
    const onBack = onBackProp ?? (pushed ? () => router.back() : undefined);
    const header = title ? (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: onBack ? spacing.xs : spacing.lg,
                paddingRight: spacing.lg,
                paddingTop: spacing.md,
                paddingBottom: spacing.sm,
                gap: spacing.xs,
            }}
        >
            {onBack ? (
                <IconButton
                    testID="back"
                    icon={ChevronLeft}
                    label={t('common.back')}
                    size={24}
                    onPress={onBack}
                />
            ) : null}
            <View style={{ flex: 1 }}>
                <Text
                    variant={onBack ? 'heading' : 'title'}
                    numberOfLines={1}
                    role="heading"
                >
                    {title}
                </Text>
                {subtitle ? (
                    <Text variant="caption" color="textMuted" numberOfLines={1}>
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {actions}
        </View>
    ) : null;
    const pad = {
        paddingLeft: navigation === 'tabs' ? insets.left : 0,
        paddingRight: insets.right,
    };
    return (
        <View
            testID={testID}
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
                    // iOS: room for the native tab bar (Liquid Glass floats
                    // over the content).
                    contentInsetAdjustmentBehavior="automatic"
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
