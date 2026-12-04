import {
    CheckCheck,
    Eye,
    MessageCircleReply,
    Send,
    TriangleAlert,
    type LucideIcon,
} from 'lucide-react-native';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { count, percent, type Results } from './model';

/**
 * One measured amount: what it is, the number, its share and a bar. The
 * words carry the meaning; the bar only lets rows be compared. One colour
 * for all amounts, red only for what went wrong.
 */
export function AmountRow({
    icon: Icon,
    label,
    hint,
    value,
    detail,
    ratio,
    tone = 'primary',
    testID,
}: {
    icon?: LucideIcon;
    label: string;
    hint?: string;
    value: string;
    /** Beside the number ("95%"). */
    detail?: string;
    /** 0–1. */
    ratio: number | null;
    tone?: 'primary' | 'danger';
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const width = Math.max(0, Math.min(1, ratio ?? 0));
    return (
        <View
            testID={testID}
            accessible
            accessibilityLabel={[label, value, detail, hint]
                .filter(Boolean)
                .join(', ')}
            style={{ gap: 6 }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: spacing.sm,
                }}
            >
                {Icon ? (
                    <Icon
                        color={
                            tone === 'danger' ? colors.danger : colors.textMuted
                        }
                        size={18}
                    />
                ) : null}
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.callout,
                        { color: colors.text, flexGrow: 1, flexShrink: 1 },
                    ]}
                >
                    {label}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.callout,
                        {
                            color: colors.text,
                            fontWeight: '600',
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {value}
                </Text>
                {detail ? (
                    <Text
                        maxFontSizeMultiplier={1.4}
                        style={[
                            systemType.subhead,
                            {
                                color: colors.textMuted,
                                minWidth: 52,
                                textAlign: 'right',
                                fontVariant: ['tabular-nums'],
                            },
                        ]}
                    >
                        {detail}
                    </Text>
                ) : null}
            </View>
            <View
                style={{
                    height: 8,
                    borderRadius: 4,
                    overflow: 'hidden',
                    backgroundColor: colors.surfaceSunken,
                }}
            >
                <View
                    style={{
                        width: `${width * 100}%`,
                        minWidth: width > 0 ? 4 : 0,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: colors[tone],
                    }}
                />
            </View>
            {hint ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {hint}
                </Text>
            ) : null}
        </View>
    );
}

/**
 * Sent, delivered, read, replied and failed: each with its number and its
 * share, and what the share is of. The bars are all of the same whole (who
 * could get it), so they shrink from step to step.
 */
export function ResultRows({ results: r }: { results: Results }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const rows = [
        ['sent', Send, r.sent, r.rates.sent],
        ['delivered', CheckCheck, r.delivered, r.rates.delivery],
        ['read', Eye, r.read, r.rates.read],
        ['replied', MessageCircleReply, r.replied, r.rates.reply],
        ['failed', TriangleAlert, r.failed, r.rates.failed],
    ] as const;
    return (
        <View style={{ gap: spacing.lg }}>
            {rows.map(([key, icon, value, rate]) => (
                <AmountRow
                    key={key}
                    testID={`result-${key}`}
                    icon={icon}
                    label={t(`campaigns.stats.${key}`)}
                    hint={t(`campaigns.shareOf.${key}`)}
                    value={count(value, intl)}
                    detail={percent(rate, intl)}
                    ratio={r.eligible ? value / r.eligible : null}
                    tone={key === 'failed' && value ? 'danger' : 'primary'}
                />
            ))}
        </View>
    );
}

/** How far the sending is; what failed is the red part at its end. */
export function ProgressBar({
    done,
    failed,
    total,
    height = 6,
}: {
    done: number;
    failed: number;
    total: number;
    height?: number;
}) {
    const { colors } = useTheme();
    const pct = (v: number) =>
        `${total ? Math.min(100, (v / total) * 100) : 0}%` as const;
    return (
        <View
            style={{
                height,
                borderRadius: height / 2,
                backgroundColor: colors.surfaceSunken,
                overflow: 'hidden',
                flexDirection: 'row',
                gap: failed ? 2 : 0,
            }}
        >
            <View
                style={{
                    width: pct(Math.max(0, done - failed)),
                    backgroundColor: colors.primary,
                }}
            />
            {failed ? (
                <View
                    style={{
                        width: pct(failed),
                        backgroundColor: colors.danger,
                    }}
                />
            ) : null}
        </View>
    );
}
