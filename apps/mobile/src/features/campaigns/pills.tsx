import type { LucideIcon } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

/** The colour of a status pill (campaign and template statuses). */
export type StatusTone =
    'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'ai';

const tones: Record<StatusTone, { bg: keyof Palette; fg: keyof Palette }> = {
    neutral: { bg: 'surfaceSunken', fg: 'textMuted' },
    primary: { bg: 'primarySoft', fg: 'onPrimarySoft' },
    success: { bg: 'success', fg: 'onSuccess' },
    warning: { bg: 'warning', fg: 'onWarning' },
    danger: { bg: 'danger', fg: 'onDanger' },
    ai: { bg: 'ai', fg: 'onAi' },
};

/** A short status label in a rounded pill, beside a cell's title. */
export function StatusPill({
    label,
    tone = 'neutral',
}: {
    label: string;
    tone?: StatusTone;
}) {
    const { colors } = useTheme();
    const c = tones[tone];
    return (
        <View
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

/**
 * A notice line (a warning, an error) for a `ScrollBody` or inside a
 * form section's `RNHostView`: an icon and text in the tone's colour.
 */
export function Notice({
    title,
    body,
    tone,
    icon: Icon,
    testID,
}: {
    title: string;
    body?: string;
    tone: 'warning' | 'danger' | 'info';
    icon?: LucideIcon;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const color =
        tone === 'danger'
            ? colors.danger
            : tone === 'warning'
              ? colors.warning
              : colors.primary;
    return (
        <View
            testID={testID}
            accessible
            accessibilityRole="alert"
            style={{
                flexDirection: 'row',
                gap: spacing.sm,
                padding: spacing.md,
                borderRadius: 12,
                borderLeftWidth: 4,
                borderLeftColor: color,
                backgroundColor: colors.surfaceSunken,
            }}
        >
            {Icon ? <Icon color={color} size={18} /> : null}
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
