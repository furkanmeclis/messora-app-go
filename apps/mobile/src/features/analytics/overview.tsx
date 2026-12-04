import { BarChart3 } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';

import { errorMessage } from '@/api/error-message';
import {
    count,
    percent,
    resultsOf,
    statusTone,
} from '@/features/campaigns/model';
import { useI18n } from '@/i18n/i18n';
import { Columns } from '@/ui/charts';
import { useTimeZone } from '@/ui/date';
import {
    ErrorNotice,
    GroupBox,
    Notice,
    Pill,
    ScrollBody,
    Segmented,
    SheetRow,
    SheetSection,
    StateView,
} from '@/ui/kit';

import { useRecentCampaigns } from './api';
import { PERIODS, sentByStart, startedWithin, type Period } from './model';
import { Headline } from './parts';

/** All campaigns that started in a period, together and each of them. */
export function Overview({
    header,
    onCampaign,
}: {
    header: ReactNode;
    onCampaign: (id: string) => void;
}) {
    const { t, intl } = useI18n();
    const tz = useTimeZone();
    const [period, setPeriod] = useState<Period>('30');
    const days = Number(period);
    const q = useRecentCampaigns(days);
    const rows = useMemo(
        () =>
            startedWithin(q.data?.campaigns ?? [], days, tz.zone)
                .map((c) => ({ c, r: resultsOf([c]) }))
                .sort((a, b) =>
                    (b.c.started_at ?? '').localeCompare(a.c.started_at ?? ''),
                ),
        [q.data, days, tz.zone],
    );
    const total = resultsOf(rows.map((x) => x.c));
    const sent = useMemo(
        () =>
            sentByStart(
                rows.map((x) => ({
                    started_at: x.c.started_at,
                    sent: x.r.sent,
                })),
                days,
                tz.zone,
                intl,
            ),
        [rows, days, tz.zone, intl],
    );
    return (
        <ScrollBody
            grouped
            testID="analytics-overview"
            refreshing={q.isRefetching}
            onRefresh={() => void q.refetch()}
        >
            {header}
            <Segmented<Period>
                testID="analytics-period"
                label={t('campaigns.analytics.period')}
                value={period}
                onChange={setPeriod}
                options={PERIODS.map((p) => ({
                    value: p,
                    label: t('campaigns.analytics.days', { count: Number(p) }),
                }))}
            />
            {q.isPending ? (
                <StateView kind="loading" />
            ) : !q.data ? (
                <ErrorNotice
                    title={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
            ) : !rows.length ? (
                <StateView
                    kind="empty"
                    icon={BarChart3}
                    title={t(
                        q.data.campaigns.some((c) => c.started_at)
                            ? 'campaigns.analytics.nothingInPeriod'
                            : 'campaigns.analytics.noCampaigns',
                    )}
                />
            ) : (
                <>
                    {q.data.capped ? (
                        <Notice
                            title={t('campaigns.analytics.capped', {
                                count: count(q.data.campaigns.length, intl),
                            })}
                        />
                    ) : null}
                    <Headline results={total} />
                    {total.sent ? (
                        <GroupBox
                            title={t('campaigns.analytics.sentMessages', {
                                count: count(total.sent, intl),
                            })}
                            footer={t(
                                days > 31
                                    ? 'campaigns.analytics.byStartWeek'
                                    : 'campaigns.analytics.byStartDay',
                            )}
                        >
                            <Columns
                                testID="analytics-sent"
                                label={t('campaigns.stats.sent')}
                                data={sent}
                                format={(v) => count(v, intl)}
                            />
                        </GroupBox>
                    ) : null}
                    <SheetSection
                        title={t('campaigns.analytics.inPeriod', {
                            count: rows.length,
                        })}
                    >
                        {rows.map(({ c, r }) => (
                            <SheetRow
                                key={c.id}
                                testID={`analytics-row-${c.id}`}
                                title={c.name}
                                subtitle={
                                    r.sent
                                        ? [
                                              `${t('campaigns.stats.sent')} ${count(r.sent, intl)}`,
                                              `${t('campaigns.stats.read')} ${percent(r.rates.read, intl)}`,
                                              `${t('campaigns.stats.replied')} ${percent(r.rates.reply, intl)}`,
                                          ].join(' · ')
                                        : t('campaigns.analytics.nothingSent')
                                }
                                trailing={
                                    c.status === 'completed' ? undefined : (
                                        <Pill
                                            tone={statusTone(c.status)}
                                            label={t(
                                                `campaigns.status.${c.status}`,
                                            )}
                                        />
                                    )
                                }
                                chevron
                                onPress={() => onCampaign(c.id)}
                            />
                        ))}
                    </SheetSection>
                </>
            )}
        </ScrollBody>
    );
}
