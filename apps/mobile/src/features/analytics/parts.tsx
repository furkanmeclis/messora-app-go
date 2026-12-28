import {
    CheckCheck,
    Eye,
    MessageCircleReply,
    UserMinus,
    type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { count, percent, type Results } from '@/features/campaigns/model';
import { useI18n } from '@/i18n/i18n';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

/** One number as a card, with what it is a part of below. */
export function Stat({
    icon: Icon,
    label,
    value,
    note,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    value: string;
    note: string;
    testID: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            testID={testID}
            accessible
            accessibilityLabel={`${label}: ${value}, ${note}`}
            style={{
                flexGrow: 1,
                // Two a row on phones; one when large text needs the width.
                flexBasis: 140,
                padding: spacing.lg,
                gap: 2,
                borderRadius: Platform.OS === 'ios' ? 12 : 16,
                backgroundColor: colors.surface,
            }}
        >
            <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
                <Icon color={colors.textMuted} size={16} />
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.textMuted, flexShrink: 1 },
                    ]}
                >
                    {label}
                </Text>
            </View>
            <Text
                maxFontSizeMultiplier={1.4}
                style={{
                    color: colors.text,
                    fontSize: 28,
                    lineHeight: 36,
                    fontWeight: '700',
                }}
            >
                {value}
            </Text>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.footnote, { color: colors.textMuted }]}
            >
                {note}
            </Text>
        </View>
    );
}

/**
 * The four numbers that say how it went, each as its share and with the
 * people behind it.
 */
export function Headline({ results: r }: { results: Results }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const of = (part: number, whole: number) =>
        t('campaigns.analytics.partOf', {
            part: count(part, intl),
            whole: count(whole, intl),
        });
    return (
        <View
            testID="analytics-headline"
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}
        >
            <Stat
                testID="analytics-kpi-delivered"
                icon={CheckCheck}
                label={t('campaigns.stats.delivered')}
                value={percent(r.rates.delivery, intl)}
                note={of(r.delivered, r.sent)}
            />
            <Stat
                testID="analytics-kpi-read"
                icon={Eye}
                label={t('campaigns.stats.read')}
                value={percent(r.rates.read, intl)}
                note={of(r.read, r.delivered)}
            />
            <Stat
                testID="analytics-kpi-replied"
                icon={MessageCircleReply}
                label={t('campaigns.stats.replied')}
                value={percent(r.rates.reply, intl)}
                note={of(r.replied, r.delivered)}
            />
            <Stat
                testID="analytics-kpi-opted_out"
                icon={UserMinus}
                label={t('campaigns.analytics.metric.opted_out')}
                value={percent(r.rates.optOut, intl)}
                note={of(r.optedOut, r.delivered)}
            />
        </View>
    );
}

/** A few choices that wrap inside a card. */
export function Chips({
    label,
    children,
}: {
    label: string;
    children: ReactNode;
}) {
    const { spacing } = useTheme();
    return (
        <View
            accessibilityLabel={label}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}
        >
            {children}
        </View>
    );
}
