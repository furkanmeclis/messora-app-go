import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';

import { MAX_FONT_SCALE, systemType } from './type';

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
 * A short status label in a capsule (a campaign's or ticket's status, a
 * role), beside a cell's title or in a header. Every tone pairs a fill
 * with its "on" colour from the palette, so it keeps 4.5:1 in both themes.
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
                numberOfLines={1}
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

export type NoticeTone = 'info' | 'warning' | 'danger';

/**
 * An attention box above content (a warning, an error, a read-only hint):
 * a tinted edge, an optional icon, a title, a body and an optional action
 * (a `NativeButton`). For React Native content (`ScrollBody`, a form
 * section's `RNHostView`, a sheet).
 */
export function Notice({
    title,
    body,
    tone = 'info',
    icon: Icon,
    action,
    testID,
}: {
    title: string;
    body?: string;
    tone?: NoticeTone;
    icon?: LucideIcon;
    action?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const tint =
        tone === 'danger'
            ? colors.danger
            : tone === 'warning'
              ? colors.warning
              : colors.primary;
    return (
        <View
            testID={testID}
            role={tone === 'info' ? undefined : 'alert'}
            accessible={!action}
            accessibilityLabel={
                action ? undefined : body ? `${title}. ${body}` : title
            }
            style={{
                flexDirection: 'row',
                gap: spacing.sm,
                padding: spacing.md,
                borderRadius: Platform.OS === 'ios' ? 12 : 16,
                borderLeftWidth: 4,
                borderLeftColor: tint,
                backgroundColor: colors.surface,
            }}
        >
            {Icon ? <Icon color={tint} size={20} /> : null}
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
                {action ? (
                    <View
                        style={{
                            alignSelf: 'flex-start',
                            marginTop: spacing.xs,
                        }}
                    >
                        {action}
                    </View>
                ) : null}
            </View>
        </View>
    );
}
