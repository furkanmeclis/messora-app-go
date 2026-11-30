import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
    ScrollView,
    Switch,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { minTouchTarget, type Palette } from '@/design/tokens';

import { PressableScale } from './pressable';
import { Text } from './text';

/** A round icon-only button with a 44 pt target and an accessible label. */
export function IconButton({
    icon: Icon,
    label,
    onPress,
    tone = 'text',
    color,
    size = 20,
    filled = false,
    disabled = false,
    testID,
    style,
}: {
    icon: LucideIcon;
    label: string;
    onPress?: () => void;
    tone?: keyof Palette;
    /** A colour outside the palette (on photos and video). */
    color?: string;
    size?: number;
    filled?: boolean;
    disabled?: boolean;
    testID?: string;
    style?: StyleProp<ViewStyle>;
}) {
    const { colors, radius } = useTheme();
    const haptics = useHaptics();
    return (
        <PressableScale
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            disabled={disabled}
            hitSlop={4}
            onPress={() => {
                haptics.selection();
                onPress?.();
            }}
            style={[
                {
                    width: minTouchTarget,
                    height: minTouchTarget,
                    borderRadius: radius.full,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: filled ? colors.primary : 'transparent',
                    opacity: disabled ? 0.4 : 1,
                },
                style,
            ]}
        >
            <Icon
                color={color ?? (filled ? colors.onPrimary : colors[tone])}
                size={size}
                strokeWidth={2.1}
            />
        </PressableScale>
    );
}

/** A filter or label chip; `selected` fills it. */
export function Chip({
    label,
    selected = false,
    onPress,
    icon: Icon,
    color,
    count,
    testID,
}: {
    label: string;
    selected?: boolean;
    onPress?: () => void;
    icon?: LucideIcon;
    /** A tag colour dot. */
    color?: string;
    count?: number;
    testID?: string;
}) {
    const { colors, radius, spacing } = useTheme();
    const haptics = useHaptics();
    const fg = selected ? colors.onPrimarySoft : colors.text;
    const body = (
        <>
            {color ? (
                <View
                    style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: color,
                    }}
                />
            ) : null}
            {Icon ? <Icon color={fg} size={14} strokeWidth={2.2} /> : null}
            <Text
                variant="label"
                numberOfLines={1}
                maxFontSizeMultiplier={1.5}
                style={{ color: fg }}
            >
                {label}
            </Text>
            {count ? (
                <Text variant="caption" style={{ color: fg, opacity: 0.8 }}>
                    {count > 99 ? '99+' : count}
                </Text>
            ) : null}
        </>
    );
    const style: ViewStyle = {
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs + 2,
        minHeight: 36,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: selected ? colors.primarySoft : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
    };
    if (!onPress)
        return (
            <View testID={testID} style={style}>
                {body}
            </View>
        );
    return (
        <PressableScale
            testID={testID}
            role="checkbox"
            accessibilityLabel={label}
            accessibilityState={{ checked: selected }}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => {
                haptics.selection();
                onPress();
            }}
            style={style}
        >
            {body}
        </PressableScale>
    );
}

/** A horizontal row of chips that scrolls when it does not fit. */
export function ChipRow({ children }: { children: ReactNode }) {
    const { spacing } = useTheme();
    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.xs,
            }}
        >
            {children}
        </ScrollView>
    );
}

/** Two to four mutually exclusive options. */
export function SegmentedControl<T extends string>({
    options,
    value,
    onChange,
    label,
    testID,
}: {
    options: { value: T; label: string; count?: number }[];
    value: T;
    onChange: (v: T) => void;
    label: string;
    testID?: string;
}) {
    const { colors, radius, spacing, elevation } = useTheme();
    const haptics = useHaptics();
    return (
        <View
            testID={testID}
            role="radiogroup"
            accessibilityLabel={label}
            style={{
                flexDirection: 'row',
                backgroundColor: colors.surfaceSunken,
                borderRadius: radius.lg,
                padding: 3,
                gap: 3,
            }}
        >
            {options.map((o) => {
                const on = o.value === value;
                return (
                    <PressableScale
                        key={o.value}
                        testID={testID ? `${testID}-${o.value}` : undefined}
                        role="radio"
                        accessibilityLabel={o.label}
                        accessibilityState={{ checked: on }}
                        pressedScale={0.98}
                        onPress={() => {
                            if (on) return;
                            haptics.selection();
                            onChange(o.value);
                        }}
                        style={[
                            {
                                flex: 1,
                                minHeight: 36,
                                borderRadius: radius.md,
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexDirection: 'row',
                                gap: spacing.xs,
                                paddingHorizontal: spacing.sm,
                                backgroundColor: on
                                    ? colors.surfaceRaised
                                    : 'transparent',
                            },
                            on ? elevation.low : null,
                        ]}
                    >
                        <Text
                            variant="label"
                            numberOfLines={1}
                            maxFontSizeMultiplier={1.4}
                            style={{
                                color: on ? colors.text : colors.textMuted,
                                fontFamily: on
                                    ? 'Inter_600SemiBold'
                                    : 'Inter_500Medium',
                            }}
                        >
                            {o.label}
                        </Text>
                        {o.count ? (
                            <Text
                                variant="caption"
                                style={{ color: colors.primary }}
                            >
                                {o.count > 99 ? '99+' : o.count}
                            </Text>
                        ) : null}
                    </PressableScale>
                );
            })}
        </View>
    );
}

/** A settings row with a switch. */
export function SwitchRow({
    title,
    subtitle,
    value,
    onValueChange,
    disabled,
    testID,
}: {
    title: string;
    subtitle?: string;
    value: boolean;
    onValueChange: (v: boolean) => void;
    disabled?: boolean;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: minTouchTarget + 12,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                opacity: disabled ? 0.55 : 1,
            }}
        >
            <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong">{title}</Text>
                {subtitle ? (
                    <Text variant="caption" color="textMuted">
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            <Switch
                testID={testID}
                accessibilityLabel={title}
                accessibilityHint={subtitle}
                value={value}
                disabled={disabled}
                onValueChange={onValueChange}
                trackColor={{
                    true: colors.primary,
                    false: colors.borderStrong,
                }}
            />
        </View>
    );
}

export type BannerTone = 'info' | 'warning' | 'danger' | 'success';

/** An inline notice: offline, closed window, plan limits, errors. */
export function Banner({
    tone = 'info',
    icon: Icon,
    title,
    body,
    action,
    testID,
}: {
    tone?: BannerTone;
    icon?: LucideIcon;
    title: string;
    body?: string;
    action?: ReactNode;
    testID?: string;
}) {
    const { colors, radius, spacing } = useTheme();
    const accent = {
        info: colors.primary,
        warning: colors.warning,
        danger: colors.danger,
        success: colors.success,
    }[tone];
    return (
        <View
            testID={testID}
            role={tone === 'danger' ? 'alert' : undefined}
            style={{
                flexDirection: 'row',
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: radius.xl,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderLeftWidth: 4,
                borderLeftColor: accent,
                alignItems: 'flex-start',
            }}
        >
            {Icon ? <Icon color={accent} size={20} /> : null}
            <View style={{ flex: 1, gap: spacing.xxs }}>
                <Text variant="bodyStrong">{title}</Text>
                {body ? (
                    <Text variant="caption" color="textMuted">
                        {body}
                    </Text>
                ) : null}
                {action ? (
                    <View style={{ marginTop: spacing.xs }}>{action}</View>
                ) : null}
            </View>
        </View>
    );
}

/** A plain surface with a border and rounded corners. */
export function Card({
    children,
    style,
    testID,
}: {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}) {
    const { colors, radius, spacing } = useTheme();
    return (
        <View
            testID={testID}
            style={[
                {
                    backgroundColor: colors.surface,
                    borderRadius: radius.xl,
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: spacing.lg,
                    gap: spacing.sm,
                },
                style,
            ]}
        >
            {children}
        </View>
    );
}
