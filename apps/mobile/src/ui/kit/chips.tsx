import { ChevronDown } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';

import { ActionMenu, type MenuItem } from './menu';
import { useBackdrop } from './page';
import { systemType } from './type';

/**
 * A filter pill (the inbox's chips): soft accent when selected. Without
 * `onPress` it is a plain view, for use as an `ActionMenu` trigger.
 */
export function FilterChip({
    label,
    selected,
    onPress,
    testID,
    leading,
    trailing,
}: {
    label: string;
    selected?: boolean;
    onPress?: () => void;
    testID?: string;
    leading?: ReactNode;
    trailing?: ReactNode;
}) {
    const { colors } = useTheme();
    const grouped = useBackdrop() === 'grouped';
    const body = (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                // Grows with large text (Android scales fonts up to 200%).
                minHeight: 32,
                paddingVertical: 4,
                paddingHorizontal: 14,
                borderRadius: 16,
                backgroundColor: selected
                    ? colors.primarySoft
                    : grouped
                      ? colors.surface
                      : colors.surfaceSunken,
            }}
        >
            {leading}
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                style={[
                    systemType.subhead,
                    {
                        color: selected
                            ? colors.onPrimarySoft
                            : colors.textMuted,
                        fontWeight: selected ? '600' : '500',
                    },
                ]}
            >
                {label}
            </Text>
            {trailing}
        </View>
    );
    if (!onPress) return body;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            onPress={onPress}
            hitSlop={{ top: 6, bottom: 6 }}
        >
            {body}
        </Pressable>
    );
}

/**
 * A chip that opens a menu of choices (a label, a status): it shows the
 * picked choice, or `label` while nothing (the `allId` choice) is picked.
 */
export function MenuChip({
    label,
    value,
    options,
    onChange,
    allId = '-',
    testID,
}: {
    label: string;
    /** The picked option's id, or `allId`. */
    value: string;
    options: readonly MenuItem[];
    onChange: (id: string) => void;
    allId?: string;
    testID?: string;
}) {
    const { colors } = useTheme();
    const picked = value !== allId;
    const title = options.find((o) => o.id === value)?.title;
    return (
        <ActionMenu
            label={label}
            title={label}
            testID={testID}
            items={options.map((o) => ({ ...o, checked: o.id === value }))}
            onSelect={onChange}
        >
            <FilterChip
                label={picked && title ? title : label}
                selected={picked}
                trailing={
                    <ChevronDown
                        color={picked ? colors.onPrimarySoft : colors.textMuted}
                        size={14}
                    />
                }
            />
        </ActionMenu>
    );
}

/** A horizontally scrolling row of chips above a list. */
export function ChipBar({
    children,
    label,
}: {
    children: ReactNode;
    /** Read by screen readers. */
    label: string;
}) {
    const { spacing } = useTheme();
    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityLabel={label}
            contentContainerStyle={{
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                alignItems: 'center',
            }}
        >
            {children}
        </ScrollView>
    );
}
