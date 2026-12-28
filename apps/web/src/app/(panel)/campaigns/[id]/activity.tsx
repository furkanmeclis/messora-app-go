'use client';

import { useId, useState } from 'react';
import { ActivityChart } from '@/components/activity-chart';
import { useDisplayPrefs } from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import { DateTimePicker } from '@/components/ui/date-picker';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useNumbers, useT } from '@/i18n/client';
import {
    ACTIVITY_KEYS,
    outsideRange,
    type ActivityQuery,
    type ActivityRange,
    type ActivitySeries,
} from '@/lib/activity-series';
import { utcToZoned, zonedToUtc } from '@/lib/timezone';
import { Panel } from './analysis-parts';

/** The campaign over time: which part of it, in which intervals. */
export function Activity({
    series: s,
    query,
    onQuery,
    busy,
    failed,
}: {
    series: ActivitySeries;
    query: ActivityQuery;
    onQuery: (q: ActivityQuery) => void;
    /** The chosen range is being read. */
    busy: boolean;
    /** Reading the chosen range failed; the former one is still shown. */
    failed: boolean;
}) {
    const t = useT();
    const { number: n } = useNumbers();
    const viewer = useDisplayPrefs();
    const id = useId();
    const [view, setView] = useState<'each' | 'total'>('each');
    const [custom, setCustom] = useState(false);
    if (!s.first_at)
        return (
            <Panel title={t('analytics.activity.title')}>
                <p className="text-sm text-muted-foreground">
                    {t('analytics.hourly.empty')}
                </p>
            </Panel>
        );
    const title = t(`analytics.activity.every.${s.interval}`);
    const range: ActivityRange = custom
        ? 'custom'
        : s.ranges.includes(query.range)
          ? query.range
          : 'all';
    const outside = outsideRange(s);
    const missing = ACTIVITY_KEYS.filter((k) => outside[k] > 0);
    return (
        <Panel
            title={
                <span className="flex items-center gap-2" aria-live="polite">
                    {title}
                    {busy && <Spinner className="size-3.5" />}
                </span>
            }
        >
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                <div className="space-y-1">
                    <p
                        className="text-xs text-muted-foreground"
                        aria-hidden="true"
                    >
                        {t('analytics.activity.range')}
                    </p>
                    <Segmented
                        aria-label={t('analytics.activity.range')}
                        value={range}
                        onValueChange={(v) => {
                            setCustom(v === 'custom');
                            // The interval that suited the former range may
                            // not suit this one.
                            if (v !== 'custom')
                                onQuery({ interval: 'auto', range: v });
                        }}
                        options={s.ranges.map((r) => ({
                            value: r,
                            label: t(`analytics.activity.ranges.${r}`),
                            testId: `activity-range-${r}`,
                        }))}
                    />
                </div>
                <div className="space-y-1">
                    <label
                        htmlFor={`${id}-interval`}
                        className="block text-xs text-muted-foreground"
                    >
                        {t('analytics.activity.interval')}
                    </label>
                    <Select
                        value={query.interval}
                        onValueChange={(v) =>
                            onQuery({
                                ...query,
                                interval: v as ActivityQuery['interval'],
                            })
                        }
                    >
                        <SelectTrigger
                            id={`${id}-interval`}
                            className="w-56 data-[size=default]:h-10"
                            data-testid="activity-interval"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="auto">
                                {query.interval === 'auto'
                                    ? t('analytics.activity.autoNow', {
                                          interval: t(
                                              `analytics.activity.intervals.${s.interval}`,
                                          ),
                                      })
                                    : t('analytics.activity.auto')}
                            </SelectItem>
                            {intervalChoices(s, query).map((v) => (
                                <SelectItem key={v} value={v}>
                                    {t(`analytics.activity.intervals.${v}`)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-1">
                    <p
                        className="text-xs text-muted-foreground"
                        aria-hidden="true"
                    >
                        {t('analytics.activity.view')}
                    </p>
                    <Segmented
                        aria-label={t('analytics.activity.view')}
                        value={view}
                        onValueChange={setView}
                        options={(['each', 'total'] as const).map((v) => ({
                            value: v,
                            label: t(`analytics.activity.views.${v}`),
                            testId: `activity-view-${v}`,
                        }))}
                    />
                </div>
            </div>
            {range === 'custom' && (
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
            )}
            {failed && (
                <p role="alert" className="text-sm text-destructive">
                    {t('analytics.forecast.failed')}
                </p>
            )}
            <ActivityChart
                series={s}
                cumulative={view === 'total'}
                label={`${title}, ${t(`analytics.activity.views.${view}`)}`}
            />
            {(missing.length > 0 || s.timezone !== viewer.timeZone) && (
                <div className="space-y-1 text-xs text-muted-foreground">
                    {missing.length > 0 && (
                        <p data-testid="activity-outside">
                            {t('analytics.activity.outside', {
                                list: missing
                                    .map(
                                        (k) =>
                                            `${t(`analytics.hourly.${k}`)} ${n(outside[k])}`,
                                    )
                                    .join(' · '),
                            })}
                        </p>
                    )}
                    {s.timezone !== viewer.timeZone && (
                        <p>
                            {t('analytics.activity.zone', {
                                zone: s.timezone,
                            })}
                        </p>
                    )}
                </div>
            )}
        </Panel>
    );
}

/** The intervals that suit the range, and the chosen one in any case. */
function intervalChoices(s: ActivitySeries, q: ActivityQuery) {
    const all = ['1m', '5m', '10m', '30m', '1h', '1d'] as const;
    return all.filter(
        (v) => v === q.interval || s.intervals.some((x) => x.interval === v),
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
    const t = useT();
    const id = useId();
    const wall = (iso: string) => utcToZoned(iso, s.timezone);
    const [from, setFrom] = useState(() =>
        wall(query.from ?? s.from ?? s.first_at!),
    );
    const [to, setTo] = useState(() => wall(query.to ?? s.to ?? s.last_at!));
    const a = zonedToUtc(from, s.timezone);
    const b = zonedToUtc(to, s.timezone);
    const wrong =
        !a || !b || b <= a
            ? t('analytics.activity.endFirst')
            : b.getTime() - a.getTime() > YEAR
              ? t('analytics.activity.tooLong')
              : null;
    return (
        <div className="flex flex-wrap items-end gap-3">
            {(
                [
                    ['from', from, setFrom],
                    ['to', to, setTo],
                ] as const
            ).map(([k, value, set]) => (
                <div key={k} className="space-y-1">
                    <label
                        htmlFor={`${id}-${k}`}
                        className="block text-xs text-muted-foreground"
                    >
                        {t(`analytics.activity.${k}`)}
                    </label>
                    <DateTimePicker
                        id={`${id}-${k}`}
                        value={value}
                        onValueChange={set}
                        timeZone={s.timezone}
                    />
                </div>
            ))}
            <Button
                variant="outline"
                disabled={wrong !== null}
                onClick={() => onApply(a!.toISOString(), b!.toISOString())}
                data-testid="activity-apply"
            >
                {t('analytics.activity.apply')}
            </Button>
            {wrong && (
                <p role="alert" className="w-full text-sm text-destructive">
                    {wrong}
                </p>
            )}
        </div>
    );
}
