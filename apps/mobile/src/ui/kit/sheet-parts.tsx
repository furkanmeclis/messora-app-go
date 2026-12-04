import {
    Check,
    ChevronRight,
    Circle,
    CircleCheck,
    CircleDot,
    type LucideIcon,
} from 'lucide-react-native';
import { Fragment, type ReactNode } from 'react';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';

import { rowKey, rowsOf } from './sections';
import { MAX_FONT_SCALE, systemType } from './type';

/**
 * React Native rows, fields and buttons for the inside of a `NativeSheet`
 * (its content is React Native, and native Expo UI views or gesture-handler
 * gestures do not belong in it). They follow the platform's metrics and
 * the system font so a sheet reads like the native lists around it.
 */

/**
 * A titled card of rows inside a sheet (`SheetRow`, `SheetInfo` or any
 * view), with hairlines between them. Without rows it draws nothing.
 * `padded` gives other content (a paragraph, a field) the card's padding.
 */
export function SheetSection({
    title,
    footer,
    padded,
    children,
    testID,
}: {
    title?: string;
    footer?: string;
    padded?: boolean;
    children?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const rows = rowsOf(children);
    if (!rows.length) return null;
    return (
        <View testID={testID} style={{ gap: spacing.sm }}>
            {title ? <SheetText kind="heading">{title}</SheetText> : null}
            <View
                style={{
                    borderRadius: Platform.OS === 'ios' ? 14 : 20,
                    backgroundColor: colors.sheetCard,
                    overflow: 'hidden',
                }}
            >
                {rows.map((row, i) => (
                    <Fragment key={rowKey(row, i)}>
                        {i > 0 ? (
                            <View
                                style={{
                                    height: StyleSheet.hairlineWidth,
                                    marginLeft: spacing.lg,
                                    backgroundColor: colors.border,
                                }}
                            />
                        ) : null}
                        {padded ? (
                            <View style={{ padding: spacing.lg }}>{row}</View>
                        ) : (
                            row
                        )}
                    </Fragment>
                ))}
            </View>
            {footer ? <SheetText kind="note">{footer}</SheetText> : null}
        </View>
    );
}

/** Text in a sheet: a block's `heading`, `body` text or a muted `note`. */
export function SheetText({
    children,
    kind = 'body',
    testID,
}: {
    children: ReactNode;
    kind?: 'heading' | 'body' | 'note';
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Text
            testID={testID}
            role={kind === 'heading' ? 'heading' : undefined}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                kind === 'body' ? systemType.callout : systemType.subhead,
                {
                    color: kind === 'note' ? colors.textMuted : colors.text,
                    fontWeight: kind === 'heading' ? '600' : '400',
                },
            ]}
        >
            {children}
        </Text>
    );
}

/** One fact: an icon, what it is, and its value under it. */
export function SheetInfo({
    icon: Icon,
    label,
    value,
    mono,
    right,
    testID,
}: {
    icon?: LucideIcon;
    label: string;
    value: string;
    /** A technical value (an address, an id): fixed width, selectable. */
    mono?: boolean;
    right?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            accessible={!right}
            accessibilityLabel={right ? undefined : `${label}, ${value}`}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 52,
                paddingHorizontal: spacing.lg,
                paddingVertical: 10,
            }}
        >
            {Icon ? <SheetIcon icon={Icon} /> : null}
            <View style={{ flex: 1, gap: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {label}
                </Text>
                <Text
                    testID={testID}
                    selectable={mono}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.callout,
                        {
                            color: colors.text,
                            fontFamily: mono
                                ? Platform.select({
                                      ios: 'Menlo',
                                      default: 'monospace',
                                  })
                                : undefined,
                            fontSize: mono ? 14 : undefined,
                        },
                    ]}
                >
                    {value}
                </Text>
            </View>
            {right}
        </View>
    );
}

export type IconTone =
    'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'ai';

const ICON_TONES: Record<IconTone, { bg: keyof Palette; fg: keyof Palette }> = {
    primary: { bg: 'primarySoft', fg: 'onPrimarySoft' },
    success: { bg: 'successSoft', fg: 'onSuccessSoft' },
    warning: { bg: 'warningSoft', fg: 'onWarningSoft' },
    danger: { bg: 'dangerSoft', fg: 'danger' },
    neutral: { bg: 'surfaceSunken', fg: 'textMuted' },
    ai: { bg: 'ai', fg: 'onAi' },
};

/** The tinted round icon of a sheet's rows, and of a `BoxRow`. */
export function SheetIcon({
    icon: Icon,
    destructive,
    tone = destructive ? 'danger' : 'primary',
}: {
    icon: LucideIcon;
    destructive?: boolean;
    tone?: IconTone;
}) {
    const { colors } = useTheme();
    const c = ICON_TONES[tone];
    return (
        <View
            style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors[c.bg],
            }}
        >
            <Icon color={colors[c.fg]} size={18} />
        </View>
    );
}

/**
 * A tappable row of a `SheetSection`: an icon, the title, a subtitle, and a
 * check (a choice) or a chevron (it leads somewhere).
 */
export function SheetRow({
    icon,
    title,
    subtitle,
    leading,
    trailing,
    checked,
    choice,
    chevron,
    destructive,
    disabled,
    onPress,
    testID,
    accessibilityLabel,
}: {
    icon?: LucideIcon;
    title: string;
    subtitle?: string;
    /** In place of `icon`: an avatar, a picture. */
    leading?: ReactNode;
    trailing?: ReactNode;
    /** A choice row: shows a check mark when true. */
    checked?: boolean;
    /**
     * Draws a control that is visible in both states in place of the check
     * mark: `checkbox` where several rows can be on, `radio` for one.
     */
    choice?: 'checkbox' | 'radio';
    chevron?: boolean;
    destructive?: boolean;
    disabled?: boolean;
    onPress?: () => void;
    testID?: string;
    /** Replaces the label read from the title and subtitle. */
    accessibilityLabel?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <Pressable
            testID={testID}
            role={choice ?? 'button'}
            accessibilityLabel={
                accessibilityLabel ??
                (subtitle ? `${title}, ${subtitle}` : title)
            }
            accessibilityState={{
                disabled: Boolean(disabled),
                ...(choice
                    ? { checked: Boolean(checked) }
                    : { selected: checked }),
            }}
            disabled={disabled || !onPress}
            onPress={onPress}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 52,
                paddingHorizontal: spacing.lg,
                paddingVertical: 10,
                opacity: disabled ? 0.5 : 1,
                backgroundColor:
                    pressed && Platform.OS === 'ios'
                        ? colors.surfaceSunken
                        : 'transparent',
            })}
        >
            {leading ??
                (icon ? (
                    <SheetIcon icon={icon} destructive={destructive} />
                ) : null)}
            <View style={{ flex: 1, gap: 2 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.body,
                        {
                            color: destructive ? colors.danger : colors.text,
                        },
                    ]}
                >
                    {title}
                </Text>
                {subtitle ? (
                    <Text
                        numberOfLines={2}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {trailing}
            {choice ? (
                <ChoiceMark kind={choice} on={Boolean(checked)} />
            ) : checked ? (
                <Check color={colors.primary} size={20} strokeWidth={2.5} />
            ) : null}
            {chevron ? (
                <ChevronRight color={colors.textMuted} size={18} />
            ) : null}
        </Pressable>
    );
}

/** The control of a choice row: a filled circle when on, an outline when off. */
export function ChoiceMark({
    kind,
    on,
}: {
    kind: 'checkbox' | 'radio';
    on: boolean;
}) {
    const { colors } = useTheme();
    if (!on) return <Circle color={colors.fieldBorder} size={24} />;
    return kind === 'radio' ? (
        <CircleDot color={colors.primary} size={24} strokeWidth={2.5} />
    ) : (
        <CircleCheck color={colors.onPrimary} fill={colors.primary} size={24} />
    );
}

/**
 * A full-width button for a sheet's main action, in React Native: filled
 * in the brand colour, or `plain` (tinted text). `loading` shows a spinner.
 */
export function SheetButton({
    label,
    icon: Icon,
    onPress,
    plain,
    destructive,
    disabled,
    loading,
    testID,
    style,
}: {
    label: string;
    icon?: LucideIcon;
    onPress: () => void;
    plain?: boolean;
    destructive?: boolean;
    disabled?: boolean;
    loading?: boolean;
    testID?: string;
    style?: StyleProp<ViewStyle>;
}) {
    const { colors } = useTheme();
    const tint = destructive ? colors.danger : colors.primary;
    const on = destructive ? colors.onDanger : colors.onPrimary;
    const off = disabled || loading;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: Boolean(off), busy: loading }}
            disabled={off}
            onPress={onPress}
            style={({ pressed }) => [
                {
                    flexDirection: 'row',
                    gap: 8,
                    minHeight: 50,
                    borderRadius: Platform.OS === 'ios' ? 12 : 25,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 16,
                    backgroundColor: plain ? 'transparent' : tint,
                    opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
                },
                style,
            ]}
        >
            {loading ? (
                <ActivityIndicator color={plain ? tint : on} />
            ) : (
                <>
                    {Icon ? <Icon color={plain ? tint : on} size={18} /> : null}
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.bodyStrong,
                            {
                                color: plain ? tint : on,
                                textAlign: 'center',
                                flexShrink: 1,
                            },
                        ]}
                    >
                        {label}
                    </Text>
                </>
            )}
        </Pressable>
    );
}
