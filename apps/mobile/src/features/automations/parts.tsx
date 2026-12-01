import type { LucideIcon } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

export type PillTone =
    'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'ai';

const tones: Record<PillTone, { bg: keyof Palette; fg: keyof Palette }> = {
    neutral: { bg: 'surfaceSunken', fg: 'textMuted' },
    primary: { bg: 'primarySoft', fg: 'onPrimarySoft' },
    success: { bg: 'success', fg: 'onSuccess' },
    warning: { bg: 'warning', fg: 'onWarning' },
    danger: { bg: 'danger', fg: 'onDanger' },
    ai: { bg: 'ai', fg: 'onAi' },
};

/**
 * A short status label in a capsule (a run's status, an agent's state),
 * in the system font. Used by automations, agents and analytics.
 */
export function Pill({
    label,
    tone = 'neutral',
    testID,
}: {
    label: string;
    tone?: PillTone;
    testID?: string;
}) {
    const { colors } = useTheme();
    const c = tones[tone];
    return (
        <View
            testID={testID}
            style={{
                backgroundColor: colors[c.bg],
                borderRadius: 999,
                paddingHorizontal: 8,
                minHeight: 20,
                justifyContent: 'center',
                alignSelf: 'flex-start',
            }}
        >
            <Text
                maxFontSizeMultiplier={1.3}
                style={[
                    systemType.caption,
                    { color: colors[c.fg], fontWeight: '600' },
                ]}
            >
                {label}
            </Text>
        </View>
    );
}

const noteTones: Record<'info' | 'warning' | 'danger', { fg: keyof Palette }> =
    {
        info: { fg: 'primary' },
        warning: { fg: 'warning' },
        danger: { fg: 'danger' },
    };

/**
 * An inline note above content (a warning, an error, a read-only hint):
 * a tinted bar with an optional icon, a title and a body.
 */
export function Note({
    title,
    body,
    tone = 'info',
    icon: Icon,
    testID,
}: {
    title: string;
    body?: string;
    tone?: 'info' | 'warning' | 'danger';
    icon?: LucideIcon;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const fg = colors[noteTones[tone].fg];
    return (
        <View
            testID={testID}
            accessible
            accessibilityLabel={body ? `${title}. ${body}` : title}
            style={{
                flexDirection: 'row',
                gap: spacing.sm,
                padding: spacing.md,
                borderRadius: 12,
                borderLeftWidth: 3,
                borderLeftColor: fg,
                backgroundColor: colors.surface,
            }}
        >
            {Icon ? <Icon color={fg} size={18} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.subhead, { color: colors.text }]}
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
        </View>
    );
}

/** Plain text in the system type scale (for GroupBox contents). */
export function Line({
    children,
    role = 'body',
    muted,
    color,
    numberOfLines,
    selectable,
    maxScale = MAX_FONT_SCALE,
    testID,
}: {
    children: React.ReactNode;
    /** Dynamic type cap (1 for fixed-size drawings). */
    maxScale?: number;
    role?: keyof typeof systemType;
    muted?: boolean;
    color?: string;
    numberOfLines?: number;
    selectable?: boolean;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Text
            testID={testID}
            numberOfLines={numberOfLines}
            selectable={selectable}
            maxFontSizeMultiplier={maxScale}
            style={[
                systemType[role],
                { color: color ?? (muted ? colors.textMuted : colors.text) },
            ]}
        >
            {children}
        </Text>
    );
}
