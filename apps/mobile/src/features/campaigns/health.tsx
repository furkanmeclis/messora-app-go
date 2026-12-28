import {
    CircleCheck,
    CircleHelp,
    OctagonAlert,
    TriangleAlert,
} from 'lucide-react-native';
import { Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { statusLabel } from '@/features/templates/labels';
import { useI18n } from '@/i18n/i18n';
import { GroupBox, MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { useCampaignHealth } from './api';
import { count, isActive, pausedReason, type Campaign } from './model';
import { Notice } from './pills';
import {
    deferredWarning,
    historyText,
    pct,
    qualityText,
    ruleAdvice,
    ruleText,
    stopSeverity,
} from './protection';

type Signal = Schemas['CampaignHealthSignal'];

/**
 * Why campaign protection stopped the campaign, or that Meta puts off many
 * of its messages while it goes on: red for a danger sign, amber for a
 * warning, each with its own title.
 */
export function ProtectionNotice({ campaign: c }: { campaign: Campaign }) {
    const { t, intl } = useI18n();
    const h = useCampaignHealth(c).data;
    const stopped = c.paused_reason === 'spam_protection';
    const running = isActive(c.status) ? deferredWarning(h) : null;
    if (!stopped && !running) return null;
    const detail = stopped ? h?.stops[0]?.detail : running;
    const danger = stopped && stopSeverity(detail) === 'danger';
    const compare =
        detail?.rule === 'deferred_rate'
            ? 'deferred'
            : detail?.rule === 'opt_out_rate'
              ? 'opted_out'
              : null;
    const body = [
        ruleText(t, intl, detail) ??
            (stopped ? pausedReason(t, 'spam_protection') : null),
        stopped ? null : t('campaigns.health.running'),
        compare && h ? historyText(t, intl, h, compare) : null,
        ruleAdvice(t, detail),
    ];
    return (
        <Notice
            testID={danger ? 'protection-danger' : 'protection-warning'}
            tone={danger ? 'danger' : 'warning'}
            icon={danger ? OctagonAlert : TriangleAlert}
            title={t(
                danger
                    ? 'campaigns.health.stoppedTitle'
                    : stopped
                      ? 'campaigns.health.stoppedWarning'
                      : 'campaigns.health.runningTitle',
            )}
            body={body.filter(Boolean).join('\n\n')}
        />
    );
}

const LEVELS = {
    ok: [CircleCheck, 'success'],
    warning: [TriangleAlert, 'warning'],
    danger: [OctagonAlert, 'danger'],
    unknown: [CircleHelp, 'textMuted'],
} as const;

/** The signals of campaign protection, each on its own. */
export function SendingHealth({ campaign: c }: { campaign: Campaign }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const h = useCampaignHealth(c).data;
    // An older server has no such answer: nothing to show.
    if (!h?.signals.length) return null;
    return (
        <GroupBox
            testID="campaign-health"
            title={t('campaigns.health.title')}
            footer={t('campaigns.health.footer')}
        >
            <View style={{ gap: spacing.md }}>
                {h.signals.map((s) => (
                    <SignalRow key={s.key} signal={s} />
                ))}
            </View>
        </GroupBox>
    );
}

function SignalRow({ signal: s }: { signal: Signal }) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const [Icon, tone] = LEVELS[s.level];
    const level = t(`campaigns.health.levels.${s.level}`);
    const label = t(`campaigns.health.signals.${s.key}`);
    const value = s.rate
        ? `${pct(s.rate.rate_pct, intl)} · ${t('campaigns.health.ofPeople', {
              count: count(s.rate.count, intl),
              attempts: count(s.rate.attempts, intl),
          })}`
        : s.key === 'account_restriction'
          ? (s.value?.replaceAll('_', ' ') ?? t('campaigns.health.none'))
          : s.key === 'template_status'
            ? s.value
                ? statusLabel(t, s.value)
                : '–'
            : qualityText(t, s.value);
    return (
        <View
            testID={`health-${s.key}`}
            accessible
            accessibilityLabel={[label, value, level].join(', ')}
            style={{ flexDirection: 'row', gap: spacing.sm }}
        >
            <Icon color={colors[tone]} size={18} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, gap: 2 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.callout, { color: colors.text }]}
                >
                    {label}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        {
                            color: colors.textMuted,
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {value}
                </Text>
            </View>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.footnote, { color: colors.textMuted }]}
            >
                {level}
            </Text>
        </View>
    );
}
