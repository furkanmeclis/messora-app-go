import {
    Banknote,
    CalendarClock,
    Clock,
    Hash,
    LayoutTemplate,
    Megaphone,
    Pencil,
    Send,
    ShieldBan,
    UsersRound,
    type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { DateTimeField, useTimeZone } from '@/ui/date';
import {
    ChoiceCard,
    ErrorNotice,
    GroupBox,
    MAX_FONT_SCALE,
    Notice,
    SheetIcon,
    SheetRow,
    SheetSection,
    systemType,
    type useFormErrors,
} from '@/ui/kit';

import { useForecast, usePreflight } from './api';
import { IysReview } from './iys-gate';
import { count, formatEta, money, percent, type WizardStep } from './model';

/** A number that decides something: what it is, how much, and a note. */
function Fact({
    icon,
    label,
    value,
    note,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    value: string;
    note?: string;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            testID={testID}
            accessible
            accessibilityLabel={[label, value, note].filter(Boolean).join(', ')}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
            }}
        >
            <SheetIcon icon={icon} />
            <View style={{ flex: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {label}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.title,
                        {
                            color: colors.text,
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {value}
                </Text>
                {note ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {note}
                    </Text>
                ) : null}
            </View>
        </View>
    );
}

/**
 * The last look before sending: how many people get it, what Meta charges,
 * how long it takes, who is left out and why, when it starts, and every
 * choice with the way back to it.
 */
export function ReviewStep({
    preflightBody,
    forecastBody,
    later,
    onLater,
    when,
    onWhen,
    presets,
    errors,
    summary,
    onEdit,
    preview,
    consentedOnly = false,
    onConsentedOnly,
    resendPlan,
}: {
    preflightBody: Schemas['CampaignPreflightRequest'] | null;
    forecastBody: Schemas['CampaignForecastRequest'] | null;
    later: boolean;
    onLater: (v: boolean) => void;
    when: string | null;
    onWhen: (iso: string | null) => void;
    presets: { key: string; label: string; at: Date }[];
    errors: ReturnType<typeof useFormErrors<string>>;
    summary: {
        name: string;
        number: string;
        audience: string;
        template: string;
    };
    onEdit: (step: WizardStep) => void;
    preview: ReactNode;
    /** Turkish numbers without recorded consent are skipped. */
    consentedOnly?: boolean;
    onConsentedOnly?: (v: boolean) => void;
    /** When the people Meta puts off are tried again (marketing). */
    resendPlan?: ReactNode;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const tz = useTimeZone();
    const preflight = usePreflight(preflightBody);
    const forecast = useForecast(forecastBody);
    const pf = preflight.data;
    const f = forecast.data;
    const limit = pf?.contact_limit ?? null;
    const used = pf?.contacts_used ?? 0;
    const added = pf?.new_contacts ?? 0;
    const overLimit = limit !== null && used + added > limit;
    const units = {
        h: t('campaigns.units.h'),
        min: t('campaigns.units.min'),
        s: t('campaigns.units.s'),
    };
    const duration = formatEta(f?.duration_seconds, units);
    const costNotes = f
        ? [
              f.cost.free > 0
                  ? t('campaigns.forecast.free', {
                        count: count(f.cost.free, intl),
                    })
                  : null,
              f.cost.not_in_rate_card > 0
                  ? t('campaigns.forecast.notInRateCard', {
                        count: count(f.cost.not_in_rate_card, intl),
                    })
                  : null,
          ].filter(Boolean)
        : [];
    const reasons = (list: Schemas['PreflightReason'][]) =>
        list
            .map(
                (r) =>
                    `${t(`campaigns.wizard.reason.${r.reason}`)}: ${count(r.count, intl)}`,
            )
            .join('\n');

    return (
        <>
            <GroupBox title={t('campaigns.wizard.forecast')}>
                {preflight.isPending ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            gap: spacing.sm,
                            alignItems: 'center',
                        }}
                    >
                        <ActivityIndicator color={colors.primary} />
                        <Text
                            style={[
                                systemType.subhead,
                                { color: colors.textMuted, flex: 1 },
                            ]}
                        >
                            {t('campaigns.wizard.checking')}
                        </Text>
                    </View>
                ) : preflight.isError ? (
                    <ErrorNotice
                        testID="preflight-failed"
                        title={errorMessage(t, preflight.error)}
                        onRetry={() => void preflight.refetch()}
                    />
                ) : pf ? (
                    <View style={{ gap: spacing.lg }}>
                        <Fact
                            testID="preflight-eligible"
                            icon={UsersRound}
                            label={t('campaigns.wizard.eligible')}
                            value={count(pf.eligible, intl)}
                            note={t('campaigns.wizard.ofTotal', {
                                total: count(pf.total, intl),
                            })}
                        />
                        {f ? (
                            <>
                                <Fact
                                    testID="forecast-cost"
                                    icon={Banknote}
                                    label={t('campaigns.forecast.cost')}
                                    value={money(
                                        f.cost.amount,
                                        f.cost.currency,
                                        intl,
                                    )}
                                    note={[
                                        ...costNotes,
                                        t('campaigns.forecast.costHint'),
                                    ].join('\n')}
                                />
                                <Fact
                                    testID="forecast-duration"
                                    icon={Clock}
                                    label={t('campaigns.wizard.estimate')}
                                    value={duration ?? '–'}
                                    note={
                                        f.duration_seconds === null
                                            ? t('campaigns.forecast.noCapacity')
                                            : f.finish_at
                                              ? t('campaigns.wizard.finishAt', {
                                                    when: tz.format(
                                                        f.finish_at,
                                                    ),
                                                })
                                              : undefined
                                    }
                                />
                            </>
                        ) : forecast.isError ? (
                            <ErrorNotice
                                testID="forecast-failed"
                                title={t('campaigns.forecast.failed')}
                                body={errorMessage(t, forecast.error)}
                                onRetry={() => void forecast.refetch()}
                            />
                        ) : (
                            <ActivityIndicator
                                color={colors.primary}
                                accessibilityLabel={t(
                                    'campaigns.forecast.loading',
                                )}
                            />
                        )}
                    </View>
                ) : null}
            </GroupBox>
            {pf?.name_problem ? (
                <Notice
                    testID="preflight-name"
                    tone="danger"
                    title={t(`channels.nameProblem.${pf.name_problem}`)}
                />
            ) : null}
            {pf && pf.eligible === 0 ? (
                <Notice
                    testID="preflight-nobody"
                    tone="danger"
                    title={t('campaigns.wizard.nobody')}
                />
            ) : null}
            {pf && limit !== null && (added > 0 || overLimit) ? (
                <Notice
                    testID="preflight-contacts"
                    tone={overLimit ? 'danger' : 'info'}
                    title={t(
                        overLimit
                            ? 'campaigns.wizard.overContactLimit'
                            : 'campaigns.wizard.newContacts',
                        {
                            count: count(added, intl),
                            used: count(used, intl),
                            limit: count(limit, intl),
                        },
                    )}
                />
            ) : null}
            {f && f.limit.limit > 0 && f.limit.windows > 1 ? (
                <Notice
                    testID="forecast-limit"
                    tone="warning"
                    title={t('campaigns.forecast.windows', {
                        remaining: count(f.limit.remaining, intl),
                        windows: f.limit.windows,
                    })}
                    body={
                        f.limit.assumed
                            ? t('channels.limitAssumed', {
                                  count: count(f.limit.limit, intl),
                              })
                            : undefined
                    }
                />
            ) : null}
            {pf?.iys && onConsentedOnly ? (
                <IysReview
                    iys={pf.iys}
                    consentedOnly={consentedOnly}
                    onConsentedOnly={onConsentedOnly}
                />
            ) : null}
            {pf?.blocked ? (
                <Notice
                    testID="preflight-blocked"
                    tone="info"
                    icon={ShieldBan}
                    title={t('campaigns.wizard.blockedTitle', {
                        count: count(pf.blocked, intl),
                    })}
                    body={reasons(pf.blocked_reasons)}
                />
            ) : null}
            {pf?.warned ? (
                <Notice
                    testID="preflight-warned"
                    tone="warning"
                    title={t('campaigns.wizard.warnedTitle', {
                        count: count(pf.warned, intl),
                    })}
                    body={reasons(pf.warned_reasons)}
                />
            ) : null}
            {f?.rates.status === 'ok' ? (
                <GroupBox
                    title={t('campaigns.forecast.rates')}
                    footer={t('campaigns.forecast.basedOn', {
                        count: f.rates.campaigns,
                    })}
                >
                    <View style={{ gap: spacing.sm }}>
                        {(
                            [
                                [
                                    'delivered',
                                    f.rates.delivery_rate,
                                    f.expected.delivered,
                                ],
                                ['read', f.rates.read_rate, f.expected.read],
                                [
                                    'replied',
                                    f.rates.reply_rate,
                                    f.expected.replied,
                                ],
                            ] as const
                        ).map(([k, rate, n]) => (
                            <View
                                key={k}
                                accessible
                                style={{
                                    flexDirection: 'row',
                                    justifyContent: 'space-between',
                                    gap: spacing.md,
                                }}
                            >
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.subhead,
                                        { color: colors.textMuted, flex: 1 },
                                    ]}
                                >
                                    {t(`campaigns.stats.${k}`)}
                                </Text>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.subhead,
                                        {
                                            color: colors.text,
                                            fontWeight: '600',
                                        },
                                    ]}
                                >
                                    {n === null ? '' : `≈ ${count(n, intl)} · `}
                                    {percent(rate, intl)}
                                </Text>
                            </View>
                        ))}
                    </View>
                </GroupBox>
            ) : null}

            <View
                role="radiogroup"
                accessibilityLabel={t('campaigns.wizard.when')}
                style={{ gap: spacing.sm }}
            >
                <ChoiceCard
                    testID="wizard-now"
                    icon={Send}
                    title={t('campaigns.wizard.sendNow')}
                    body={t('campaigns.wizard.sendNowHint')}
                    selected={!later}
                    onPress={() => onLater(false)}
                />
                <ChoiceCard
                    testID="wizard-later"
                    icon={CalendarClock}
                    title={t('campaigns.wizard.sendLater')}
                    body={t('campaigns.wizard.sendLaterHint')}
                    selected={later}
                    onPress={() => onLater(true)}
                >
                    <DateTimeField
                        testID="wizard-when"
                        label={t('campaigns.wizard.when')}
                        value={when}
                        onChange={onWhen}
                        min={new Date()}
                        presets={presets}
                        {...errors.field('schedule')}
                    />
                </ChoiceCard>
            </View>

            {resendPlan}

            <SheetSection title={t('campaigns.wizard.summary')}>
                <SheetRow
                    testID="summary-name"
                    icon={Megaphone}
                    title={summary.name || '–'}
                    subtitle={t('campaigns.wizard.name')}
                    trailing={<Pencil color={colors.textMuted} size={16} />}
                    onPress={() => onEdit('basics')}
                />
                <SheetRow
                    testID="summary-number"
                    icon={Hash}
                    title={summary.number}
                    subtitle={t('campaigns.number')}
                    trailing={<Pencil color={colors.textMuted} size={16} />}
                    onPress={() => onEdit('basics')}
                />
                <SheetRow
                    testID="summary-audience"
                    icon={UsersRound}
                    title={summary.audience}
                    subtitle={t('campaigns.audience')}
                    trailing={<Pencil color={colors.textMuted} size={16} />}
                    onPress={() => onEdit('audience')}
                />
                <SheetRow
                    testID="summary-template"
                    icon={LayoutTemplate}
                    title={summary.template}
                    subtitle={t('campaigns.template')}
                    trailing={<Pencil color={colors.textMuted} size={16} />}
                    onPress={() => onEdit('template')}
                />
            </SheetSection>
            {preview}
        </>
    );
}
