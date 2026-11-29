import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';

import { Text } from './text';

export type BadgeTone =
    'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'ai';

const tones: Record<BadgeTone, { bg: keyof Palette; fg: keyof Palette }> = {
    neutral: { bg: 'surfaceSunken', fg: 'textMuted' },
    primary: { bg: 'primarySoft', fg: 'onPrimarySoft' },
    success: { bg: 'success', fg: 'onSuccess' },
    warning: { bg: 'warning', fg: 'onWarning' },
    danger: { bg: 'danger', fg: 'onDanger' },
    ai: { bg: 'ai', fg: 'onAi' },
};

/** A short status label, or an unread count when `count` is set. */
export function Badge({
    label,
    count,
    tone = 'neutral',
}: {
    label?: string;
    count?: number;
    tone?: BadgeTone;
}) {
    const { colors, radius, spacing } = useTheme();
    const t = tones[tone];
    const text =
        count !== undefined
            ? count > 99
                ? '99+'
                : String(count)
            : (label ?? '');
    return (
        <View
            style={{
                backgroundColor: colors[t.bg],
                borderRadius: radius.full,
                paddingHorizontal:
                    count !== undefined ? spacing.xs + 2 : spacing.sm,
                minWidth: 20,
                height: 20,
                alignItems: 'center',
                justifyContent: 'center',
                alignSelf: 'flex-start',
            }}
        >
            <Text
                variant="caption"
                maxFontSizeMultiplier={1.3}
                style={{ color: colors[t.fg], fontFamily: 'Inter_600SemiBold' }}
            >
                {text}
            </Text>
        </View>
    );
}
