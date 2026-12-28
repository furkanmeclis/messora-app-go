'use client';

import {
    Bar as ChartBar,
    BarChart,
    CartesianGrid,
    XAxis,
    YAxis,
} from 'recharts';
import {
    BellOff,
    CheckCheck,
    CircleCheck,
    CircleHelp,
    Clock,
    LogOut,
    OctagonAlert,
    Phone,
    ShieldAlert,
    ShieldCheck,
    TriangleAlert,
    type LucideIcon,
} from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
    ChartContainer,
    ChartLegend,
    ChartLegendContent,
    ChartTooltip,
    ChartTooltipContent,
    type ChartConfig,
} from '@/components/ui/chart';
import { useNumbers, useT } from '@/i18n/client';
import { fillTimeline } from '@/lib/campaign-protection';
import type { Schemas } from '@/lib/types';
import { metaValueLabel } from '../campaign-ui';
import {
    historyText,
    pct,
    ProtectionAlert,
    ruleText,
    totalsText,
} from '../protection-text';
import { Panel, ToneIcon, toneStyle } from './analysis-parts';

type Health = Schemas['CampaignHealth'];
type Signal = Schemas['CampaignHealthSignal'];

const ICONS: Record<Signal['key'], LucideIcon> = {
    spam_limit: ShieldAlert,
    account_restriction: ShieldAlert,
    template_status: CheckCheck,
    number_quality: Phone,
    template_quality: ShieldCheck,
    opt_out: LogOut,
    deferred: Clock,
    marketing_off: BellOff,
};

const LEVELS: Record<Signal['level'], { color: string; icon: LucideIcon }> = {
    ok: { color: 'var(--success)', icon: CircleCheck },
    warning: { color: 'var(--warning)', icon: TriangleAlert },
    danger: { color: 'var(--destructive)', icon: OctagonAlert },
    unknown: { color: 'var(--muted-foreground)', icon: CircleHelp },
};

/** Messages Meta puts off in a campaign that goes on: a warning. */
export function DeferredWarning({ health }: { health: Health }) {
    const t = useT();
    const numbers = useNumbers();
    const s = health.signals.find((x) => x.key === 'deferred');
    if (s?.level !== 'warning' || !s.judged) return null;
    const detail = {
        rule: 'deferred_rate',
        scope: s.judged.attempts === health.window ? 'window' : 'campaign',
        count: s.judged.count,
        attempts: s.judged.attempts,
        rate_pct: s.judged.rate_pct,
        threshold_pct: s.threshold_pct,
    };
    return (
        <ProtectionAlert
            severity="warning"
            title={t('analytics.spam.titleRunning')}
            data-testid="deferred-warning"
        >
            <p>
                {ruleText(t, numbers, detail)} {t('analytics.spam.running')}
            </p>
            <p>{historyText(t, numbers, health, 'deferred')}</p>
            <p>{t('analytics.spam.advice.deferred_rate')}</p>
        </ProtectionAlert>
    );
}

/** The signals of campaign protection, each on its own, and over time. */
export function SendingHealth({ health: h }: { health: Health }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    return (
        <div className="space-y-4" data-testid="sending-health">
            <p className="text-sm text-muted-foreground">
                {t('analytics.health.description')}{' '}
                {t('analytics.quality.noSpamReports')}
            </p>
            {!h.enabled && (
                <Alert>
                    <AlertDescription>
                        {t('analytics.health.protectionOff')}
                    </AlertDescription>
                </Alert>
            )}
            <ul className="grid gap-3 md:grid-cols-2">
                {h.signals.map((s) => (
                    <SignalCard key={s.key} s={s} health={h} />
                ))}
            </ul>
            {h.enabled && h.since && (
                <p className="text-xs text-muted-foreground">
                    {t('analytics.health.since', {
                        date: formatDateTime(h.since),
                    })}
                </p>
            )}
            <Timeline health={h} />
            <Stops stops={h.stops} />
        </div>
    );
}

const TOTAL_OF = {
    opt_out: 'opted_out',
    deferred: 'deferred',
    marketing_off: 'marketing_off',
} as const;

function SignalCard({ s, health }: { s: Signal; health: Health }) {
    const t = useT();
    const numbers = useNumbers();
    const level = LEVELS[s.level];
    const LevelIcon = level.icon;
    const total =
        s.key === 'opt_out' || s.key === 'deferred' || s.key === 'marketing_off'
            ? TOTAL_OF[s.key]
            : null;
    const stops =
        s.key === 'marketing_off' ? 'never' : s.stops ? 'stops' : 'warns';
    const value = s.rate
        ? pct(numbers, s.rate.rate_pct)
        : s.key === 'account_restriction'
          ? (s.value?.replaceAll('_', ' ') ?? t('analytics.health.none'))
          : metaValueLabel(t, s.value);
    return (
        <li
            style={toneStyle(level.color)}
            className="flex min-w-0 gap-3 rounded-xl border border-(--tone)/30 bg-card p-4"
            data-testid={`health-${s.key}`}
            data-level={s.level}
        >
            <ToneIcon icon={ICONS[s.key]} />
            <div className="min-w-0 flex-1 space-y-1 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <h4 className="font-medium">
                        {t(`analytics.health.signals.${s.key}`)}
                    </h4>
                    <span className="flex items-center gap-1 text-xs font-medium">
                        <LevelIcon
                            aria-hidden
                            className="size-3.5 text-(--tone)"
                        />
                        {t(`analytics.health.levels.${s.level}`)}
                    </span>
                </div>
                <p className="text-lg font-semibold break-words tabular-nums first-letter:uppercase">
                    {value}
                    {s.rate && (
                        <span className="ml-2 text-sm font-normal text-muted-foreground">
                            {t('analytics.health.ofPeople', {
                                count: numbers.number(s.rate.count),
                                attempts: numbers.number(s.rate.attempts),
                            })}
                        </span>
                    )}
                </p>
                <div className="space-y-1 text-xs text-muted-foreground">
                    {s.judged && s.judged.attempts > 0 && (
                        <p>
                            {t('analytics.health.judged', {
                                count: numbers.number(s.judged.count),
                                attempts: numbers.number(s.judged.attempts),
                                rate: pct(numbers, s.judged.rate_pct),
                                threshold: pct(numbers, s.threshold_pct),
                            })}
                        </p>
                    )}
                    {s.start_value && s.start_value !== s.value && (
                        <p>
                            {t('analytics.health.atStart', {
                                value: metaValueLabel(t, s.start_value),
                            })}
                        </p>
                    )}
                    {total && s.rate && s.rate.attempts > 0 && (
                        <p>{historyText(t, numbers, health, total)}</p>
                    )}
                    {total && s.key in TOTAL_OF && (
                        <p>
                            {t(
                                `analytics.health.hints.${s.key as keyof typeof TOTAL_OF}`,
                            )}
                        </p>
                    )}
                    {health.enabled && (
                        <p className="font-medium text-foreground/80">
                            {t(`analytics.health.${stops}`)}
                        </p>
                    )}
                </div>
            </div>
        </li>
    );
}

const SERIES = [
    'deferred',
    'marketing_off',
    'opted_out',
    'spam_limited',
] as const;
const COLORS = {
    deferred: 'var(--warning)',
    marketing_off: 'var(--chart-1)',
    opted_out: 'var(--chart-2)',
    spam_limited: 'var(--destructive)',
};

function Timeline({ health: h }: { health: Health }) {
    const t = useT();
    const { number: n } = useNumbers();
    const formatDateTime = useFormatDateTime();
    const config: ChartConfig = Object.fromEntries(
        SERIES.map((k) => [
            k,
            { label: t(`analytics.health.series.${k}`), color: COLORS[k] },
        ]),
    );
    const points = fillTimeline(h.timeline, h.timeline_unit, {
        attempts: 0,
        deferred: 0,
        marketing_off: 0,
        opted_out: 0,
        spam_limited: 0,
    });
    const columns = ['attempts', ...SERIES] as const;
    const signals = h.timeline.some((p) => SERIES.some((k) => p[k] > 0));
    return (
        <Panel title={t('analytics.health.timeline')}>
            {h.timeline.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('analytics.health.timelineEmpty')}
                </p>
            ) : (
                <>
                    {signals && (
                        <ChartContainer
                            config={config}
                            className="aspect-auto h-56 w-full"
                            role="img"
                            aria-label={t('analytics.health.timeline')}
                        >
                            <BarChart
                                data={points}
                                margin={{ left: 0, right: 8 }}
                                accessibilityLayer={false}
                            >
                                <CartesianGrid vertical={false} />
                                <XAxis
                                    dataKey="at"
                                    tickFormatter={formatDateTime}
                                    tickLine={false}
                                    axisLine={false}
                                    minTickGap={24}
                                />
                                <YAxis
                                    tickLine={false}
                                    axisLine={false}
                                    allowDecimals={false}
                                    width={40}
                                />
                                <ChartTooltip
                                    content={
                                        <ChartTooltipContent
                                            labelFormatter={(_, items) =>
                                                formatDateTime(
                                                    String(
                                                        items[0]?.payload?.at,
                                                    ),
                                                )
                                            }
                                        />
                                    }
                                />
                                {SERIES.map((k) => (
                                    <ChartBar
                                        key={k}
                                        dataKey={k}
                                        stackId="signals"
                                        fill={`var(--color-${k})`}
                                        maxBarSize={36}
                                    />
                                ))}
                                <ChartLegend
                                    content={
                                        <ChartLegendContent className="flex-wrap" />
                                    }
                                />
                            </BarChart>
                        </ChartContainer>
                    )}
                    <div className="max-h-56 overflow-auto text-xs">
                        <table className="w-full tabular-nums">
                            <thead className="text-muted-foreground">
                                <tr>
                                    <th className="py-1 text-left font-medium">
                                        {t('analytics.health.time')}
                                    </th>
                                    {columns.map((k) => (
                                        <th
                                            key={k}
                                            className="py-1 pl-3 text-right font-medium"
                                        >
                                            {t(`analytics.health.series.${k}`)}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {h.timeline.map((p) => (
                                    <tr key={p.at} className="border-t">
                                        <td className="py-1 whitespace-nowrap">
                                            {formatDateTime(p.at)}
                                        </td>
                                        {columns.map((k) => (
                                            <td
                                                key={k}
                                                className="py-1 pl-3 text-right"
                                            >
                                                {n(p[k])}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </Panel>
    );
}

function Stops({ stops }: { stops: Health['stops'] }) {
    const t = useT();
    const numbers = useNumbers();
    const formatDateTime = useFormatDateTime();
    return (
        <Panel title={t('analytics.health.stopsTitle')}>
            {stops.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('analytics.health.noStops')}
                </p>
            ) : (
                <ul className="space-y-3">
                    {stops.map((s) => (
                        <li key={s.paused_at}>
                            <ProtectionAlert
                                severity={s.severity}
                                title={formatDateTime(s.paused_at)}
                            >
                                <p>
                                    {ruleText(t, numbers, s.detail) ??
                                        t('analytics.spam.title')}
                                </p>
                                {s.detail.totals != null && (
                                    <p>{totalsText(t, numbers, s.detail)}</p>
                                )}
                                {s.resumed_at && (
                                    <p>
                                        {t('analytics.health.resumedAt', {
                                            date: formatDateTime(s.resumed_at),
                                        })}
                                    </p>
                                )}
                            </ProtectionAlert>
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    );
}
