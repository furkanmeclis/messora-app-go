import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';

import { MAX_FONT_SCALE, systemType } from './type';

/** The round mark of a choice: a ring, and a dot when it is picked. */
export function RadioMark({ selected }: { selected: boolean }) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: selected ? 6.5 : 1.5,
                borderColor: selected ? colors.primary : colors.borderStrong,
                backgroundColor: colors.surface,
            }}
        />
    );
}

/**
 * One choice of a few as a card: an icon, what it is, a line that explains
 * it, and a radio mark. The picked card has the accent's outline and shows
 * `children` (what to fill in for this choice). For React Native content;
 * put the cards in a view with `role="radiogroup"`.
 */
export function ChoiceCard({
    icon: Icon,
    title,
    body,
    trailing,
    selected,
    disabled,
    onPress,
    children,
    testID,
}: {
    icon?: LucideIcon;
    title: string;
    body?: string;
    /** A short value at the end of the title's line (a count). */
    trailing?: string;
    selected: boolean;
    disabled?: boolean;
    onPress: () => void;
    children?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            style={{
                borderRadius: Platform.OS === 'ios' ? 14 : 16,
                borderWidth: selected ? 2 : 1,
                margin: selected ? 0 : 1,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: colors.surface,
                opacity: disabled ? 0.5 : 1,
                overflow: 'hidden',
            }}
        >
            <Pressable
                testID={testID}
                role="radio"
                accessibilityLabel={[title, trailing, body]
                    .filter(Boolean)
                    .join(', ')}
                accessibilityState={{
                    checked: selected,
                    disabled: Boolean(disabled),
                }}
                disabled={disabled}
                onPress={onPress}
                android_ripple={{ color: colors.border }}
                style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    padding: spacing.md,
                    minHeight: 60,
                    backgroundColor:
                        pressed && Platform.OS === 'ios'
                            ? colors.surfaceSunken
                            : 'transparent',
                })}
            >
                {Icon ? (
                    <View
                        style={{
                            width: 36,
                            height: 36,
                            borderRadius: 11,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: selected
                                ? colors.primarySoft
                                : colors.surfaceSunken,
                        }}
                    >
                        <Icon
                            color={
                                selected
                                    ? colors.onPrimarySoft
                                    : colors.textMuted
                            }
                            size={19}
                        />
                    </View>
                ) : null}
                <View style={{ flex: 1, gap: 2 }}>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.callout,
                            { color: colors.text, fontWeight: '600' },
                        ]}
                    >
                        {title}
                    </Text>
                    {body ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            {body}
                        </Text>
                    ) : null}
                </View>
                {trailing ? (
                    <Text
                        maxFontSizeMultiplier={1.4}
                        style={[
                            systemType.subhead,
                            {
                                color: colors.textMuted,
                                fontVariant: ['tabular-nums'],
                            },
                        ]}
                    >
                        {trailing}
                    </Text>
                ) : null}
                <RadioMark selected={selected} />
            </Pressable>
            {selected && children ? (
                <View
                    style={{
                        paddingHorizontal: spacing.md,
                        paddingBottom: spacing.md,
                        gap: spacing.md,
                    }}
                >
                    {children}
                </View>
            ) : null}
        </View>
    );
}
