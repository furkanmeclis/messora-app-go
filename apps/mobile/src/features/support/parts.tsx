import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import type { TicketStatus } from './api';

export type Tone = 'primary' | 'warning' | 'success' | 'neutral' | 'danger';

export const STATUS_TONE: Record<TicketStatus, Tone> = {
    open: 'primary',
    pending: 'warning',
    resolved: 'success',
    closed: 'neutral',
};

/** A small rounded status label, readable in light and dark. */
export function Pill({
    label,
    tone = 'neutral',
}: {
    label: string;
    tone?: Tone;
}) {
    const { colors } = useTheme();
    const [bg, fg] =
        tone === 'primary'
            ? [colors.primarySoft, colors.onPrimarySoft]
            : tone === 'success'
              ? [colors.success, colors.onSuccess]
              : tone === 'warning'
                ? [colors.warning, colors.onWarning]
                : tone === 'danger'
                  ? [colors.danger, colors.onDanger]
                  : [colors.surfaceSunken, colors.textMuted];
    return (
        <View
            style={{
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 10,
                backgroundColor: bg,
            }}
        >
            <Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                style={[systemType.caption, { color: fg, fontWeight: '600' }]}
            >
                {label}
            </Text>
        </View>
    );
}

/** A 44 pt icon button in the brand tint (toolbars, composers). */
export function IconTap({
    icon: Icon,
    label,
    onPress,
    disabled,
    active,
    color,
    size = 20,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    onPress: () => void;
    disabled?: boolean;
    /** Highlighted (a toggle that is on). */
    active?: boolean;
    color?: string;
    size?: number;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{
                disabled: Boolean(disabled),
                selected: active,
            }}
            disabled={disabled}
            hitSlop={4}
            onPress={onPress}
            style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
                backgroundColor: active ? colors.primarySoft : 'transparent',
            })}
        >
            <Icon
                color={
                    color ?? (active ? colors.onPrimarySoft : colors.primary)
                }
                size={size}
            />
        </Pressable>
    );
}

/** A line of muted footnote text. */
export function Muted({
    children,
    center,
    testID,
}: {
    children: ReactNode;
    center?: boolean;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Text
            testID={testID}
            selectable
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType.footnote,
                {
                    color: colors.textMuted,
                    textAlign: center ? 'center' : undefined,
                },
            ]}
        >
            {children}
        </Text>
    );
}

/** An inline error message (a failed send). */
export function ErrorNote({ title, body }: { title: string; body?: string }) {
    const { colors, spacing } = useTheme();
    return (
        <View
            accessible
            accessibilityRole="alert"
            style={{
                padding: spacing.md,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.danger,
                gap: 2,
            }}
        >
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    { color: colors.danger, fontWeight: '600' },
                ]}
            >
                {title}
            </Text>
            {body ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.text }]}
                >
                    {body}
                </Text>
            ) : null}
        </View>
    );
}
