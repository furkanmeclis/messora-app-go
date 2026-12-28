import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { Line } from '@/features/automations/parts';
import { count } from '@/features/campaigns/model';
import { useI18n } from '@/i18n/i18n';
import { Steps, StepSwatch, TICK_WIDTH } from '@/ui/charts';
import { DateTimeField, useTimeZone, zoneLabel } from '@/ui/date';
import {
    ErrorNotice,
    FilterChip,
    GroupBox,
    MenuChip,
    SheetButton,
} from '@/ui/kit';

import {
    ACTIVITY_KEYS,
    activityRows,
    axisTicks,
    intervalChoices,
    outsideRange,
    rowLabel,
    type ActivityInterval,
    type ActivityKey,
    type ActivityQuery,
    type ActivityRange,
    type ActivitySeries,
} from './activity';
import { Chips } from './parts';

/**
 * As on the panel: read is a blue of its own, since next to delivered both
 * must be told apart, also when colour vision is impaired.
 */
const READ = { light: '#1597C8', dark: '#2A93C9' };
const DASH: Partial<Record<ActivityKey, string>> = {
    read: '7 2',
    replied: '2 2',
    failed: '7 2 2 2',
};

/** The campaign over time: which part of it, in which intervals. */
export function ActivityPanel({
    series: s,
    query,
    onQuery,
    busy,
    error,
    onRetry,
}: {
    series: ActivitySeries;
    query: ActivityQuery;
    onQuery: (q: ActivityQuery) => void;
    /** The chosen range is being read; the former one is still shown. */
    busy: boolean;
    /** Why the chosen range could not be read. */
    error?: string;
    onRetry: () => void;
}) {
    const { t, intl } = useI18n();
    const { spacing, colors, scheme } = useTheme();
    const tz = useTimeZone();
    const [width, setWidth] = useState(300);
    const [cumulative, setCumulative] = useState(false);
    const [custom, setCustom] = useState(false);
    const [hidden, setHidden] = useState<readonly ActivityKey[]>([]);
    const daily = s.interval === '1d';
    const rows = useMemo(() => activityRows(s, cumulative), [s, cumulative]);
    const labels = useMemo(
        () => rows.map((r) => rowLabel(r, daily, s.timezone, intl)),
        [rows, daily, s.timezone, intl],
    );
    const ticks = useMemo(
        () =>
            axisTicks(
                rows,
                daily,
                Math.floor(width / TICK_WIDTH),
                s.timezone,
                intl,
            ),
        [rows, daily, width, s.timezone, intl],
    );
    if (!s.first_at) return null;
    const color: Record<ActivityKey, string> = {
        sent: colors.primary,
        delivered: colors.success,
        read: READ[scheme],
        replied: colors.warning,
        failed: colors.danger,
    };
    const shown = ACTIVITY_KEYS.filter((k) => !hidden.includes(k));
    const title = t(`campaigns.analytics.activity.every.${s.interval}`);
    const range: ActivityRange = custom
        ? 'custom'
        : s.ranges.includes(query.range)
          ? query.range
          : 'all';
    const rangeName = t(`campaigns.analytics.activity.ranges.${range}`);
    const autoName =
        query.interval === 'auto'
            ? t('campaigns.analytics.activity.autoNow', {
                  interval: t(
                      `campaigns.analytics.activity.intervals.${s.interval}`,
                  ),
              })
            : t('campaigns.analytics.activity.auto');
    const intervalName =
        query.interval === 'auto'
            ? autoName
            : t(`campaigns.analytics.activity.intervals.${query.interval}`);
    const outside = outsideRange(s);
    const missing = ACTIVITY_KEYS.filter((k) => outside[k] > 0);
    return (
        <GroupBox
            testID="analytics-activity"
            title={title}
            footer={[
                t('campaigns.analytics.activity.touch'),
                missing.length
                    ? t('campaigns.analytics.activity.outside', {
                          list: missing
                              .map(
                                  (k) =>
                                      `${t(`campaigns.stats.${k}`)} ${count(outside[k], intl)}`,
                              )
                              .join(' · '),
                      })
                    : null,
                s.timezone !== tz.zone
                    ? t('campaigns.analytics.activity.zone', {
                          zone: zoneLabel(
                              new Date(s.first_at),
                              s.timezone,
                              intl,
                          ),
                      })
                    : null,
            ]
                .filter(Boolean)
                .join('\n')}
        >
            <View
                style={{ gap: spacing.md }}
                onLayout={(e) =>
                    setWidth(Math.round(e.nativeEvent.layout.width) || 300)
                }
            >
                <Chips label={title}>
                    <MenuChip
                        testID="activity-range"
                        label={`${t('campaigns.analytics.activity.range')}: ${rangeName}`}
                        value={range}
                        options={s.ranges.map((r) => ({
                            id: r,
                            title: t(
                                `campaigns.analytics.activity.ranges.${r}`,
                            ),
                        }))}
                        onChange={(id) => {
                            setCustom(id === 'custom');
                            // The interval that suited the former range may
                            // not suit this one.
                            if (id !== 'custom')
                                onQuery({
                                    interval: 'auto',
                                    range: id as ActivityRange,
                                });
                        }}
                    />
                    <MenuChip
                        testID="activity-interval"
                        label={`${t('campaigns.analytics.activity.interval')}: ${intervalName}`}
                        value={query.interval}
                        options={[
                            { id: 'auto', title: autoName },
                            ...intervalChoices(
                                s,
                                query.interval,
                                Math.floor(width / 2.5),
                            ).map((v) => ({
                                id: v,
                                title: t(
                                    `campaigns.analytics.activity.intervals.${v}`,
                                ),
                            })),
                        ]}
                        onChange={(id) =>
                            onQuery({
                                ...query,
                                interval: id as ActivityInterval | 'auto',
                            })
                        }
                    />
                    {/* As high as the menus beside it. */}
                    <View style={{ minHeight: 36, justifyContent: 'center' }}>
                        <FilterChip
                            testID="activity-cumulative"
                            label={t('campaigns.analytics.activity.cumulative')}
                            selected={cumulative}
                            onPress={() => setCumulative(!cumulative)}
                        />
                    </View>
                </Chips>
                {range === 'custom' ? (
                    <CustomRange
                        series={s}
                        query={query}
                        onApply={(from, to) =>
                            onQuery({
                                interval: 'auto',
                                range: 'custom',
                                from,
                                to,
                            })
                        }
                    />
                ) : null}
                <Chips label={t('campaigns.analytics.activity.measures')}>
                    {ACTIVITY_KEYS.map((k) => {
                        const on = shown.includes(k);
                        return (
                            <FilterChip
                                key={k}
                                testID={`analytics-time-${k}`}
                                label={t(`campaigns.stats.${k}`)}
                                selected={on}
                                trailing={
                                    <View style={{ opacity: on ? 1 : 0.4 }}>
                                        <StepSwatch
                                            color={color[k]}
                                            dash={DASH[k]}
                                        />
                                    </View>
                                }
                                // The last one stays.
                                onPress={() =>
                                    on
                                        ? shown.length > 1 &&
                                          setHidden([...hidden, k])
                                        : setHidden(
                                              hidden.filter((x) => x !== k),
                                          )
                                }
                            />
                        );
                    })}
                </Chips>
                {error ? (
                    <ErrorNotice title={error} onRetry={onRetry} />
                ) : busy ? (
                    <Line role="footnote" muted>
                        {t('common.loading')}
                    </Line>
                ) : null}
                <View style={{ opacity: busy ? 0.5 : 1 }}>
                    <Steps
                        key={`${s.interval}-${s.from}`}
                        testID="analytics-series"
                        label={title}
                        labels={labels}
                        ticks={ticks}
                        series={shown.map((k) => ({
                            key: k,
                            label: t(`campaigns.stats.${k}`),
                            color: color[k],
                            dash: DASH[k],
                            values: rows.map((r) => r[k]),
                        }))}
                        format={(v) => count(v, intl)}
                    />
                </View>
            </View>
        </GroupBox>
    );
}

const YEAR = 366 * 86_400_000;

function CustomRange({
    series: s,
    query,
    onApply,
}: {
    series: ActivitySeries;
    query: ActivityQuery;
    onApply: (from: string, to: string) => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const [from, setFrom] = useState(query.from ?? s.from ?? s.first_at!);
    const [to, setTo] = useState(query.to ?? s.to ?? s.last_at!);
    const length = Date.parse(to) - Date.parse(from);
    const wrong =
        length <= 0
            ? t('campaigns.analytics.activity.endFirst')
            : length > YEAR
              ? t('campaigns.analytics.activity.tooLong')
              : null;
    return (
        <View style={{ gap: spacing.md }}>
            <DateTimeField
                testID="activity-from"
                label={t('campaigns.analytics.activity.from')}
                value={from}
                zone={s.timezone}
                onChange={(v) => v && setFrom(v)}
            />
            <DateTimeField
                testID="activity-to"
                label={t('campaigns.analytics.activity.to')}
                value={to}
                zone={s.timezone}
                error={wrong}
                onChange={(v) => v && setTo(v)}
            />
            <SheetButton
                testID="activity-apply"
                label={t('campaigns.analytics.activity.apply')}
                disabled={wrong !== null}
                onPress={() => onApply(from, to)}
            />
        </View>
    );
}
