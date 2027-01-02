import { ChevronDown, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { HUES, softColors, type Hue } from '@/design/color';
import { useTheme } from '@/design/theme';
import { touchSlop } from '@/design/tokens';

import { ActionMenu, type MenuItem } from './menu';
import { systemType } from './type';

const CHIP_HEIGHT = 36;

/**
 * A filter above a list: an icon, its name and how many it holds ("All 24"),
 * on a soft accent when selected, outlined otherwise. Without
 * `onPress` it is a plain view, for use as an `ActionMenu` trigger.
 */
export function FilterChip({
    label,
    icon: Icon,
    hue,
    count,
    selected,
    onPress,
    testID,
    leading,
    trailing,
}: {
    label: string;
    icon?: LucideIcon;
    /** The icon's own colour; the accent or grey without it. */
    hue?: Hue;
    /** Left out while unknown (an older server does not send it). */
    count?: number | string | null;
    selected?: boolean;
    onPress?: () => void;
    testID?: string;
    leading?: ReactNode;
    trailing?: ReactNode;
}) {
    const { colors, scheme } = useTheme();
    const number =
        count == null
            ? undefined
            : Number(count) > 999
              ? '999+'
              : String(count);
    const body = (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                // Grows with large text (Android scales fonts up to 200%).
                minHeight: CHIP_HEIGHT,
                paddingVertical: 4,
                paddingLeft: Icon || leading ? 10 : 13,
                paddingRight: trailing ? 10 : 13,
                borderRadius: CHIP_HEIGHT / 2,
                borderWidth: 1,
                borderColor: selected ? colors.primarySoft : colors.border,
                backgroundColor: selected ? colors.primarySoft : colors.surface,
            }}
        >
            {leading ??
                (Icon ? (
                    <Icon
                        size={16}
                        color={
                            hue
                                ? softColors(HUES[hue], scheme).fg
                                : selected
                                  ? colors.onPrimarySoft
                                  : colors.textMuted
                        }
                    />
                ) : null)}
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                style={[
                    systemType.subhead,
                    {
                        color: selected ? colors.onPrimarySoft : colors.text,
                        fontWeight: '600',
                    },
                ]}
            >
                {label}
            </Text>
            {number ? (
                <Text
                    maxFontSizeMultiplier={1.4}
                    style={[
                        systemType.footnote,
                        {
                            color: selected
                                ? colors.onPrimarySoft
                                : colors.textMuted,
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {number}
                </Text>
            ) : null}
            {trailing}
        </View>
    );
    if (!onPress) return body;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={number ? `${label}, ${number}` : label}
            accessibilityState={{ selected }}
            onPress={onPress}
            hitSlop={touchSlop(CHIP_HEIGHT)}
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
    icon,
    value,
    options,
    onChange,
    allId = '-',
    testID,
}: {
    label: string;
    icon?: LucideIcon;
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
                icon={icon}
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
