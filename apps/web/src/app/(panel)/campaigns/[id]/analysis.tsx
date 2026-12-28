'use client';

import { pricingCategoryLabel, pricingTypeLabel } from '@/i18n/pricing';
import { costText, metaValueLabel } from '../campaign-ui';
import {
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
    useTransition,
} from 'react';
import {
    Area,
    AreaChart,
    Bar as ChartBar,
    BarChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    XAxis,
    YAxis,
} from 'recharts';
import {
    Calculator,
    ChartPie,
    CheckCheck,
    CircleDollarSign,
    Download,
    Bot,
    FileSpreadsheet,
    FileText,
    Gauge,
    Infinity as InfinityIcon,
    LayoutDashboard,
    LogOut,
    Phone,
    RefreshCw,
    ShieldCheck,
    Sparkles,
    Target,
    TriangleAlert,
    Users,
    type LucideIcon,
} from 'lucide-react';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { useFormatDateTime } from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    ChartContainer,
    ChartLegend,
    ChartLegendContent,
    ChartTooltip,
    ChartTooltipContent,
    type ChartConfig,
} from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import type { Numbers } from '@/i18n/numbers';
import type { MessageKey, Translate } from '@/i18n/translate';
import { costState, withQuietHours } from '@/lib/campaign-counts';
import { formatCredits } from '@/lib/plan';
import { cn } from '@/lib/utils';
import type { Campaign } from '@/lib/types';
import {
    createExportAction,
    listExportsAction,
    loadAnalysisAction,
    loadBreakdownAction,
    setReactionMapAction,
    type BreakdownBucket,
    type CampaignAnalytics,
    type CampaignExport,
    type ForecastVsActual,
} from '../analytics-actions';
import {
    Bar,
    Panel,
    ToneCard,
    ToneIcon,
    toneOf,
    toneStyle,
} from './analysis-parts';

/**
 * A source tag: Meta's figure or Messora's own calculation. compact shows
 * only its icon, for places with many figures.
 */
export function SourceBadge({
    source,
    compact = false,
}: {
    source: 'meta' | 'system';
    compact?: boolean;
}) {
    const t = useT();
    const Icon = source === 'meta' ? InfinityIcon : Calculator;
    const label = t(`analytics.source.${source}`);
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                {compact ? (
                    <span
                        role="img"
                        aria-label={label}
                        className="shrink-0 text-muted-foreground/70"
                        data-source={source}
                    >
                        <Icon className="size-3.5" />
                    </span>
                ) : (
                    <Badge
                        variant={source === 'meta' ? 'secondary' : 'outline'}
                        className="text-[10px] font-normal"
                        data-source={source}
                    >
                        <Icon aria-hidden />
                        {label}
                    </Badge>
                )}
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
                {t(
                    source === 'meta'
                        ? 'analytics.source.metaHint'
                        : 'analytics.source.systemHint',
                )}
            </TooltipContent>
        </Tooltip>
    );
}

const TAB_ICONS = {
    overview: LayoutDashboard,
    cost: CircleDollarSign,
    quality: ShieldCheck,
    breakdowns: ChartPie,
    forecast: Target,
    reports: FileText,
} satisfies Record<string, LucideIcon>;

type Perms = { edit: boolean; start: boolean };

/**
 * The campaign's analysis center. Counters come live with the campaign's
 * realtime events (counts); the rest is re-read when they change, at most
 * every few seconds — no polling.
 */
export function CampaignAnalysis({
    campaign,
    counts,
    perms,
}: {
    campaign: Campaign;
    counts: Record<string, number>;
    perms: Perms;
}) {
    const t = useT();
    const [data, setData] = useState<{
        analytics: CampaignAnalytics;
        forecast: ForecastVsActual;
    } | null>(null);
    const [failed, setFailed] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const load = useCallback(async () => {
        const r = await loadAnalysisAction(campaign.id);
        if (r.ok) {
            setData(r.data);
            setFailed(false);
        } else setFailed(true);
    }, [campaign.id]);
    const key = JSON.stringify(counts);
    useEffect(() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void load(), data ? 2500 : 0);
        return () => clearTimeout(timer.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, load]);

    return (
        <Card className="min-w-0" data-testid="analysis-center">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                    <span
                        aria-hidden
                        className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground"
                    >
                        <Gauge className="size-4" />
                    </span>
                    {t('analytics.title')}
                </CardTitle>
                <CardDescription>{t('analytics.description')}</CardDescription>
                {/* What the small icons next to the figures mean. */}
                <div className="flex flex-wrap gap-2 pt-1">
                    <SourceBadge source="meta" />
                    <SourceBadge source="system" />
                </div>
            </CardHeader>
            <CardContent>
                <Tabs defaultValue="overview" className="space-y-4">
                    <TabsList className="flex h-auto! flex-wrap justify-start">
                        {(
                            [
                                'overview',
                                'cost',
                                'quality',
                                'breakdowns',
                                'forecast',
                                'reports',
                            ] as const
                        ).map((k) => {
                            const Icon = TAB_ICONS[k];
                            return (
                                <TabsTrigger
                                    key={k}
                                    value={k}
                                    data-testid={`analysis-tab-${k}`}
                                >
                                    <Icon aria-hidden />
                                    {t(`analytics.tabs.${k}`)}
                                </TabsTrigger>
                            );
                        })}
                    </TabsList>
                    {!data ? (
                        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                            {failed ? (
                                t('analytics.forecast.failed')
                            ) : (
                                <Spinner />
                            )}
                        </div>
                    ) : (
                        <>
                            <TabsContent value="overview">
                                <Overview
                                    a={data.analytics}
                                    counts={counts}
                                    campaign={campaign}
                                    canEdit={perms.edit}
                                />
                            </TabsContent>
                            <TabsContent value="cost">
                                <Cost
                                    a={data.analytics}
                                    sent={counts.a_sent ?? 0}
                                />
                            </TabsContent>
                            <TabsContent value="quality">
                                <Quality a={data.analytics} counts={counts} />
                            </TabsContent>
                            <TabsContent value="breakdowns">
                                <Breakdowns campaignId={campaign.id} />
                            </TabsContent>
                            <TabsContent value="forecast">
                                <ForecastVsActualView
                                    f={data.forecast}
                                    priced={data.analytics.priced}
                                    unpriced={data.analytics.unpriced}
                                />
                            </TabsContent>
                        </>
                    )}
                    <TabsContent value="reports">
                        <Reports campaignId={campaign.id} />
                    </TabsContent>
                </Tabs>
            </CardContent>
        </Card>
    );
}

function metricLabel(t: Translate, key: string): string {
    return t(`analytics.metrics.${key}` as MessageKey);
}

/** Live value of a metric: the realtime counters win over the last read. */
function liveValue(key: string, value: number, counts: Record<string, number>) {
    const map: Record<string, string> = {
        sent: 'a_sent',
        delivered: 'a_delivered',
        read: 'a_read',
        failed: 'a_failed',
        pending: 'a_pending',
        rejected: 'a_rejected',
        unknown: 'a_unknown',
        blocked: 'a_blocked',
        replied: 'a_replied',
        positive: 'a_positive',
        negative: 'a_negative',
        neutral: 'a_neutral',
        opted_out: 'a_opted_out',
        err_131048: 'a_err_131048',
        err_131049: 'a_err_131049',
        err_131050: 'a_err_131050',
    };
    const k = map[key];
    // Who waits for a later try is a figure of its own, neither
    // pending nor rejected.
    if (k && typeof counts[k] === 'number') {
        const retry = counts.recipients_retry ?? 0;
        if (key === 'pending')
            return Math.max(0, counts[k] - retry - (counts.deferred ?? 0));
        if (key === 'rejected') return Math.max(0, counts[k] - retry);
    }
    if (key === 'audience' && typeof counts.recipients === 'number')
        return counts.recipients;
    return k && typeof counts[k] === 'number' ? counts[k] : value;
}

/** The figures that carry the result; the others follow as a compact list. */
const HEADLINE = [
    { key: 'audience', rate: null },
    { key: 'delivered', rate: 'delivery' },
    { key: 'read', rate: 'read' },
    { key: 'replied', rate: 'reply' },
    { key: 'positive', rate: 'positive' },
] as const;
const FUNNEL = ['audience', 'sent', 'delivered', 'read', 'replied'] as const;
const FUNNEL_RATE = {
    audience: null,
    sent: 'sent',
    delivered: 'delivery',
    read: 'read',
    replied: 'reply',
} as const;
const REACTIONS = ['positive', 'neutral', 'negative'] as const;

function Overview({
    a,
    counts,
    campaign,
    canEdit,
}: {
    a: CampaignAnalytics;
    counts: Record<string, number>;
    campaign: Campaign;
    canEdit: boolean;
}) {
    const t = useT();
    const metrics = a.metrics
        .filter((m) => !m.key.startsWith('err_'))
        .flatMap((m) => {
            const live = { ...m, value: liveValue(m.key, m.value, counts) };
            const retry =
                (counts.recipients_retry ?? 0) + (counts.deferred ?? 0);
            return m.key === 'pending' && retry > 0
                ? [live, { ...m, key: 'retry_waiting', value: retry }]
                : [live];
        });
    const value = (key: string) =>
        metrics.find((m) => m.key === key)?.value ?? 0;
    return (
        <div className="space-y-4">
            <Metrics metrics={metrics} rates={a.rates} />
            {(counts.a_auto_replied ?? 0) > 0 && (
                <p
                    className="flex items-center gap-1.5 text-sm text-muted-foreground"
                    data-testid="analysis-auto-replied"
                >
                    <Bot aria-hidden className="size-4 shrink-0" />
                    {t('autoReplies.campaign', {
                        count: counts.a_auto_replied!,
                    })}
                </p>
            )}
            <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
                <Funnel value={value} rates={a.rates} />
                <Reactions value={value} />
            </div>
            <Hourly points={a.hourly} />
            <Rates rates={a.rates} />
            <ReactionMapEditor
                campaignId={campaign.id}
                buttons={a.quick_replies}
                value={
                    (campaign.reaction_map ?? {}) as Record<string, Reaction>
                }
                canEdit={canEdit}
            />
        </div>
    );
}

function Metrics({
    metrics,
    rates,
}: {
    metrics: CampaignAnalytics['metrics'];
    rates: CampaignAnalytics['rates'];
}) {
    const t = useT();
    const { number: n, percent: pct } = useNumbers();
    const headline = HEADLINE.flatMap((h) => {
        const m = metrics.find((x) => x.key === h.key);
        return m
            ? [{ ...m, of: h.rate, rate: h.rate ? rates[h.rate] : null }]
            : [];
    });
    const rest = metrics.filter((m) => !HEADLINE.some((h) => h.key === m.key));
    return (
        <dl className="space-y-3" data-testid="analysis-metrics">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                {headline.map((m) => {
                    const tone = toneOf(m.key);
                    return (
                        <ToneCard
                            key={m.key}
                            color={tone.color}
                            className="first:col-span-2 lg:first:col-span-1"
                            data-metric={m.key}
                        >
                            <dt className="flex items-start justify-between gap-2 text-sm font-medium">
                                <span className="flex min-w-0 flex-col gap-2">
                                    <ToneIcon icon={tone.icon} />
                                    {metricLabel(t, m.key)}
                                </span>
                                <SourceBadge source={m.source} compact />
                            </dt>
                            <dd className="mt-1 space-y-2">
                                <span className="flex flex-wrap items-baseline gap-x-2">
                                    <span className="text-2xl font-bold tracking-tight tabular-nums">
                                        {n(m.value)}
                                    </span>
                                    {m.rate != null && (
                                        <span className="text-sm font-medium text-muted-foreground tabular-nums">
                                            {pct(m.rate)}
                                        </span>
                                    )}
                                </span>
                                <Bar share={m.rate ?? (m.value > 0 ? 1 : 0)} />
                                {m.of && (
                                    <span className="block text-xs text-muted-foreground">
                                        {t(`analytics.rates.${m.of}`)}
                                    </span>
                                )}
                            </dd>
                        </ToneCard>
                    );
                })}
            </div>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-5">
                {rest.map((m) => {
                    const { color, icon: Icon } = toneOf(m.key);
                    return (
                        <div
                            key={m.key}
                            style={toneStyle(color)}
                            className="bg-card px-3 py-2.5"
                            data-metric={m.key}
                        >
                            <dt className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                                <span className="flex min-w-0 items-center gap-1.5">
                                    <Icon
                                        aria-hidden
                                        className="size-3.5 shrink-0 text-(--tone)"
                                    />
                                    {metricLabel(t, m.key)}
                                </span>
                                <SourceBadge source={m.source} compact />
                            </dt>
                            <dd
                                className={cn(
                                    'text-lg font-semibold tabular-nums',
                                    m.value === 0 && 'text-muted-foreground',
                                )}
                            >
                                {n(m.value)}
                            </dd>
                        </div>
                    );
                })}
            </div>
        </dl>
    );
}

function Funnel({
    value,
    rates,
}: {
    value: (key: string) => number;
    rates: CampaignAnalytics['rates'];
}) {
    const t = useT();
    const { number: n, percent: pct } = useNumbers();
    const base = value('audience');
    return (
        <Panel
            title={t('analytics.funnel.title')}
            hint={t('analytics.funnel.hint')}
        >
            <ol className="space-y-2" data-testid="analysis-funnel">
                {FUNNEL.map((k) => {
                    const { color, icon: Icon } = toneOf(k);
                    const v = value(k);
                    const share = base > 0 ? v / base : 0;
                    // The bar compares with the audience; the percentage is
                    // the rate the cards show.
                    const key = FUNNEL_RATE[k];
                    const rate = key ? rates[key] : null;
                    return (
                        <li
                            key={k}
                            style={toneStyle(color)}
                            className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[9rem_1fr_auto]"
                        >
                            <span className="flex min-w-0 items-center gap-2">
                                <Icon
                                    aria-hidden
                                    className="size-4 shrink-0 text-(--tone)"
                                />
                                <span className="truncate">
                                    {metricLabel(t, k)}
                                </span>
                            </span>
                            <Bar
                                share={share}
                                className="order-last col-span-2 h-4 rounded-md sm:order-none sm:col-span-1 sm:h-7 [&>div]:rounded-md"
                            />
                            <span className="w-28 text-right tabular-nums">
                                <span className="font-semibold">{n(v)}</span>{' '}
                                <span className="text-xs text-muted-foreground">
                                    {rate != null ? pct(rate) : ''}
                                </span>
                            </span>
                        </li>
                    );
                })}
            </ol>
        </Panel>
    );
}

function Reactions({ value }: { value: (key: string) => number }) {
    const t = useT();
    const { number: n, percent: pct } = useNumbers();
    const data = REACTIONS.map((k) => ({
        key: k,
        name: metricLabel(t, k),
        value: value(k),
        color: toneOf(k).color,
    }));
    const total = data.reduce((sum, d) => sum + d.value, 0);
    const open = Math.max(0, value('replied') - total);
    const config: ChartConfig = Object.fromEntries(
        data.map((d) => [d.key, { label: d.name, color: d.color }]),
    );
    return (
        <Panel
            title={t('analytics.reactions.title')}
            hint={
                open > 0
                    ? t('analytics.reactions.unclassified', { count: open })
                    : undefined
            }
        >
            {total === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('analytics.reactions.empty')}
                </p>
            ) : (
                <div className="flex items-center gap-4">
                    <div className="relative size-32 shrink-0">
                        <ChartContainer
                            config={config}
                            className="aspect-square size-32"
                            role="img"
                            aria-label={t('analytics.reactions.title')}
                        >
                            <PieChart accessibilityLayer={false}>
                                <ChartTooltip
                                    content={
                                        <ChartTooltipContent
                                            nameKey="key"
                                            hideLabel
                                        />
                                    }
                                />
                                <Pie
                                    data={data.filter((d) => d.value > 0)}
                                    rootTabIndex={-1}
                                    dataKey="value"
                                    nameKey="key"
                                    innerRadius={42}
                                    outerRadius={60}
                                    paddingAngle={2}
                                    strokeWidth={0}
                                >
                                    {data
                                        .filter((d) => d.value > 0)
                                        .map((d) => (
                                            <Cell key={d.key} fill={d.color} />
                                        ))}
                                </Pie>
                            </PieChart>
                        </ChartContainer>
                        <span className="pointer-events-none absolute inset-0 grid place-items-center text-xl font-bold tabular-nums">
                            {n(total)}
                        </span>
                    </div>
                    <ul className="min-w-0 flex-1 space-y-2 text-sm">
                        {data.map((d) => (
                            <li key={d.key} className="flex items-center gap-2">
                                <span
                                    aria-hidden
                                    className="size-2.5 shrink-0 rounded-full"
                                    style={{ background: d.color }}
                                />
                                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                                    {d.name}
                                </span>
                                <span className="font-semibold tabular-nums">
                                    {n(d.value)}{' '}
                                    <span className="font-normal text-muted-foreground">
                                        {pct(d.value / total, 0)}
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </Panel>
    );
}

const HOURLY = ['sent', 'delivered', 'read', 'replied'] as const;

function Hourly({ points }: { points: CampaignAnalytics['hourly'] }) {
    const t = useT();
    const { number: n } = useNumbers();
    const formatDateTime = useFormatDateTime();
    const gradient = useId().replaceAll(':', '');
    const config: ChartConfig = Object.fromEntries(
        HOURLY.map((k) => [
            k,
            { label: t(`analytics.hourly.${k}`), color: toneOf(k).color },
        ]),
    );
    const series = withQuietHours(points, {
        sent: 0,
        delivered: 0,
        read: 0,
        replied: 0,
        failed: 0,
    });
    const hour = (at: number) => formatDateTime(new Date(at).toISOString());
    return (
        <Panel title={t('analytics.hourly.title')}>
            {series.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('analytics.hourly.empty')}
                </p>
            ) : (
                <>
                    <ChartContainer
                        config={config}
                        className="aspect-auto h-64 w-full"
                        role="img"
                        aria-label={t('analytics.hourly.title')}
                    >
                        <AreaChart
                            data={series}
                            margin={{ left: 0, right: 8 }}
                            accessibilityLayer={false}
                        >
                            <defs>
                                {HOURLY.map((k) => (
                                    <linearGradient
                                        key={k}
                                        id={`${gradient}-${k}`}
                                        x1="0"
                                        y1="0"
                                        x2="0"
                                        y2="1"
                                    >
                                        <stop
                                            offset="0%"
                                            stopColor={`var(--color-${k})`}
                                            stopOpacity={0.35}
                                        />
                                        <stop
                                            offset="100%"
                                            stopColor={`var(--color-${k})`}
                                            stopOpacity={0.02}
                                        />
                                    </linearGradient>
                                ))}
                            </defs>
                            <CartesianGrid vertical={false} />
                            <XAxis
                                dataKey="at"
                                type="number"
                                scale="time"
                                domain={['dataMin', 'dataMax']}
                                tickFormatter={hour}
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
                                        indicator="dot"
                                        labelFormatter={(_, items) =>
                                            hour(Number(items[0]?.payload?.at))
                                        }
                                    />
                                }
                            />
                            {HOURLY.map((k) => (
                                <Area
                                    key={k}
                                    dataKey={k}
                                    type="linear"
                                    stroke={`var(--color-${k})`}
                                    fill={`url(#${gradient}-${k})`}
                                    strokeWidth={2.5}
                                    dot={points.length <= 6}
                                />
                            ))}
                            <ChartLegend content={<ChartLegendContent />} />
                        </AreaChart>
                    </ChartContainer>
                    <details className="text-xs">
                        <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">
                            {t('overview.home.dashboard.table')}
                        </summary>
                        <div className="mt-2 max-h-56 overflow-auto">
                            <table className="w-full tabular-nums">
                                <thead className="text-muted-foreground">
                                    <tr>
                                        <th className="py-1 text-left font-medium">
                                            {t('analytics.hourly.hour')}
                                        </th>
                                        {HOURLY.map((k) => (
                                            <th
                                                key={k}
                                                className="py-1 text-right font-medium"
                                            >
                                                {t(`analytics.hourly.${k}`)}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {points.map((p) => (
                                        <tr key={p.hour} className="border-t">
                                            <td className="py-1">
                                                {formatDateTime(p.hour)}
                                            </td>
                                            {HOURLY.map((k) => (
                                                <td
                                                    key={k}
                                                    className="py-1 text-right"
                                                >
                                                    {n(p[k])}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </details>
                </>
            )}
        </Panel>
    );
}

const RATES = [
    ['sent', 'sent'],
    ['delivery', 'delivered'],
    ['read', 'read'],
    ['reply', 'replied'],
    ['positive', 'positive'],
    ['negative', 'negative'],
    ['opt_out', 'opted_out'],
] as const;

function Rates({ rates }: { rates: CampaignAnalytics['rates'] }) {
    const t = useT();
    const { percent: pct } = useNumbers();
    return (
        <Panel
            title={t('analytics.rates.title')}
            badge={<SourceBadge source="system" />}
        >
            <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
                {RATES.map(([k, tone]) => (
                    <div
                        key={k}
                        style={toneStyle(toneOf(tone).color)}
                        className="space-y-1.5"
                    >
                        <div className="flex justify-between gap-2 text-sm">
                            <dt className="text-muted-foreground">
                                {t(`analytics.rates.${k}`)}
                            </dt>
                            <dd className="font-semibold tabular-nums">
                                {pct(rates[k])}
                            </dd>
                        </div>
                        <Bar share={rates[k] ?? 0} />
                    </div>
                ))}
            </dl>
        </Panel>
    );
}

type Reaction = 'positive' | 'negative' | 'neutral';
const NONE = 'none';

/**
 * Quick reply button → positive / negative / neutral. Used in the wizard
 * (onChange) and on the detail page (saved with its own button).
 */
export function ReactionMapEditor({
    campaignId,
    buttons,
    value,
    canEdit,
    onChange,
    onlyButtons = false,
}: {
    campaignId?: string;
    buttons: string[];
    value: Record<string, Reaction>;
    canEdit: boolean;
    onChange?: (v: Record<string, Reaction>) => void;
    /** Leaves out stored answers the template has no button for. */
    onlyButtons?: boolean;
}) {
    const t = useT();
    const { guard } = useReauth();
    const [map, setMap] = useState(value);
    const [pending, startTransition] = useTransition();
    const keys = Array.from(
        new Set([...buttons, ...(onlyButtons ? [] : Object.keys(map))]),
    );
    const set = (k: string, v: string) => {
        const next = { ...map };
        if (v === NONE) delete next[k];
        else next[k] = v as Reaction;
        setMap(next);
        onChange?.(next);
    };
    return (
        <div
            className="space-y-3 rounded-xl border p-4"
            data-testid="reaction-map"
        >
            <div>
                <p className="flex items-center gap-2 text-sm font-medium">
                    {t('analytics.reactionMap.title')}
                    <SourceBadge source="system" />
                </p>
                <p className="text-xs text-muted-foreground">
                    {t('analytics.reactionMap.description')}
                </p>
            </div>
            {keys.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('analytics.reactionMap.noButtons')}
                </p>
            ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                    {keys.map((k) => (
                        <div key={k} className="flex items-center gap-2">
                            <span
                                aria-hidden
                                className="size-2.5 shrink-0 rounded-full"
                                style={{
                                    background: map[k]
                                        ? toneOf(map[k]).color
                                        : 'var(--border)',
                                }}
                            />
                            <span className="min-w-0 flex-1 truncate rounded-md border bg-muted/40 px-2 py-1 text-sm">
                                {k}
                            </span>
                            <Select
                                value={map[k] ?? NONE}
                                onValueChange={(v) => set(k, v)}
                                disabled={!canEdit}
                            >
                                <SelectTrigger
                                    className="w-36"
                                    aria-label={`${t('analytics.reactionMap.button')} ${k}`}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={NONE}>
                                        {t('analytics.reactionMap.none')}
                                    </SelectItem>
                                    {(
                                        [
                                            'positive',
                                            'negative',
                                            'neutral',
                                        ] as const
                                    ).map((r) => (
                                        <SelectItem key={r} value={r}>
                                            {t(`analytics.metrics.${r}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    ))}
                </div>
            )}
            {campaignId && canEdit && keys.length > 0 && (
                <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() =>
                        startTransition(async () => {
                            const r = await guard(() =>
                                setReactionMapAction(campaignId, map),
                            );
                            if (notify(r)) {
                                const { toast } = await import('sonner');
                                toast.success(t('analytics.reactionMap.saved'));
                            }
                        })
                    }
                >
                    {pending && <Spinner />}
                    {t('analytics.reactionMap.save')}
                </Button>
            )}
        </div>
    );
}

function Cost({ a, sent }: { a: CampaignAnalytics; sent: number }) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const numbers = useNumbers();
    const { amount: money, number: n } = numbers;
    const costOf = (amount: string | null | undefined) =>
        costText(t, numbers, {
            amount,
            currency: a.currency,
            priced: a.priced,
            unpriced: a.unpriced,
        });
    const sum = (f: (x: CampaignAnalytics['ai_cost'][number]) => number) =>
        a.ai_cost.reduce((s, x) => s + f(x), 0);
    // Cost and tokens belong to the company's own keys; Messora AI is paid
    // with AI credits and hides both.
    const own = a.ai_cost.filter((x) => x.cost !== null);
    const credits = sum((x) => x.credits);
    const aiCost = [
        ...own.map((x) => money(x.cost, x.currency)),
        ...(credits > 0 || (a.ai_cost.length > 0 && own.length === 0)
            ? [
                  t('analytics.cost.credits', {
                      credits: formatCredits(credits, locale),
                  }),
              ]
            : []),
    ];
    const usage = {
        requests: n(sum((x) => x.requests)),
        conversations: n(sum((x) => x.conversations)),
    };
    return (
        <div className="space-y-4">
            <div className="grid gap-3 lg:grid-cols-3">
                <ToneCard color="var(--primary)">
                    <p className="flex items-center gap-2 text-sm font-medium">
                        <ToneIcon icon={CircleDollarSign} />
                        <span className="min-w-0 flex-1">
                            {t('analytics.cost.total')}
                        </span>
                        <SourceBadge source="system" compact />
                    </p>
                    <p
                        className="mt-3 text-3xl font-bold tracking-tight tabular-nums"
                        data-testid="cost-total"
                    >
                        {a.priced === 0 && Number(a.total_cost) > 0
                            ? // Only the AI part is known.
                              costText(t, numbers, {
                                  amount: a.total_cost,
                                  currency: a.currency,
                                  priced: 1,
                                  unpriced: a.unpriced,
                              })
                            : costOf(a.total_cost)}
                    </p>
                </ToneCard>
                <ToneCard color="var(--chart-2)">
                    <p className="flex items-center gap-2 text-sm font-medium">
                        <ToneIcon icon={toneOf('sent').icon} />
                        <span className="min-w-0 flex-1">
                            {t('analytics.cost.estimate')}
                        </span>
                        <SourceBadge source="system" compact />
                    </p>
                    <p
                        className="mt-3 text-2xl font-semibold tabular-nums"
                        data-testid="cost-estimate"
                    >
                        {costOf(a.cost_estimate)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {t('analytics.cost.estimateHint')}{' '}
                        {t('analytics.cost.priced', {
                            priced: n(a.priced),
                            total: n(sent),
                        })}
                        {a.unpriced > 0 &&
                            ` ${t('analytics.cost.unpriced', { count: a.unpriced })}`}
                    </p>
                </ToneCard>
                <ToneCard color="var(--chart-5)">
                    <p className="flex items-center gap-2 text-sm font-medium">
                        <ToneIcon icon={Sparkles} />
                        <span className="min-w-0 flex-1">
                            {t('analytics.cost.ai')}
                        </span>
                        <SourceBadge source="system" compact />
                    </p>
                    <p
                        className="mt-3 text-2xl font-semibold tabular-nums"
                        data-testid="cost-ai"
                    >
                        {aiCost.length === 0
                            ? money('0', a.currency)
                            : aiCost.join(' + ')}
                    </p>
                    {a.ai_cost.length > 0 && (
                        <p
                            className="mt-1 text-xs text-muted-foreground tabular-nums"
                            data-testid="cost-ai-usage"
                        >
                            {own.length > 0
                                ? t('analytics.cost.aiUsage', {
                                      ...usage,
                                      tokens: n(
                                          sum(
                                              (x) =>
                                                  (x.input_tokens ?? 0) +
                                                  (x.output_tokens ?? 0),
                                          ),
                                      ),
                                  })
                                : t('analytics.cost.aiUsageCredits', usage)}
                        </p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                        {t('analytics.cost.aiHint')}
                    </p>
                </ToneCard>
            </div>
            <Panel title={t('analytics.cost.byCategory')}>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>
                                {t('analytics.cost.category')}
                            </TableHead>
                            <TableHead>{t('analytics.cost.type')}</TableHead>
                            <TableHead className="text-right">
                                {t('analytics.cost.messages')}
                            </TableHead>
                            <TableHead className="text-right">
                                {t('analytics.cost.amount')}
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {a.cost_breakdown.map((c) => (
                            <TableRow key={`${c.category}-${c.type}`}>
                                <TableCell>
                                    {pricingCategoryLabel(t, c.category)}
                                </TableCell>
                                <TableCell>
                                    <span className="inline-flex items-center gap-2">
                                        {pricingTypeLabel(t, c.type)}{' '}
                                        <SourceBadge source="meta" />
                                    </span>
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                    {n(c.messages)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                    {money(c.cost, c.currency)}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Panel>
            <Panel
                title={t('analytics.cost.reconciled')}
                badge={<SourceBadge source="meta" />}
                hint={t('analytics.cost.reconciledHint')}
            >
                {a.reconciled.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('analytics.cost.noReconciled')}
                    </p>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('analytics.cost.day')}</TableHead>
                                <TableHead>
                                    {t('analytics.cost.category')}
                                </TableHead>
                                <TableHead className="text-right">
                                    {t('analytics.cost.volume')}
                                </TableHead>
                                <TableHead className="text-right">
                                    {t('analytics.cost.amount')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {a.reconciled.map((d) => (
                                <TableRow key={`${d.day}-${d.category}`}>
                                    <TableCell>{d.day}</TableCell>
                                    <TableCell>
                                        {pricingCategoryLabel(t, d.category)}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">
                                        {n(d.volume)}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">
                                        {money(d.cost, d.currency)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Panel>
        </div>
    );
}

function eventText(t: Translate, kind: string, p: Record<string, unknown>) {
    const s = (v: unknown) => metaValueLabel(t, v);
    if (kind === 'quality_rating_change')
        return t('analytics.quality.kinds.quality_rating_change', {
            from: s(p.from),
            to: s(p.to),
        });
    if (kind === 'template_change')
        return t('analytics.quality.kinds.template_change', {
            template: String(p.template ?? '—'),
            statusFrom: s(p.status_from),
            statusTo: s(p.status_to),
            qualityFrom: s(p.quality_from),
            qualityTo: s(p.quality_to),
        });
    if (kind === 'message_template_quality_update')
        return t('analytics.quality.kinds.message_template_quality_update');
    return t('analytics.quality.kinds.other', {
        kind: kind.replaceAll('_', ' '),
    });
}

/** Green, yellow and red as Meta rates a number, a template or its state. */
function healthColor(v: string | null | undefined): string {
    switch (v?.toUpperCase()) {
        case 'GREEN':
        case 'HIGH':
        case 'APPROVED':
            return 'var(--success)';
        case 'YELLOW':
        case 'MEDIUM':
        case 'PENDING':
        case 'PAUSED':
            return 'var(--warning)';
        case 'RED':
        case 'LOW':
        case 'REJECTED':
        case 'DISABLED':
            return 'var(--destructive)';
        default:
            return 'var(--muted-foreground)';
    }
}

function Signal({
    metric,
    icon: Icon,
    label,
    source,
    bad,
    children,
}: {
    metric?: string;
    icon: LucideIcon;
    label: string;
    source: 'meta' | 'system';
    bad: boolean;
    children: React.ReactNode;
}) {
    return (
        <div
            style={toneStyle(bad ? 'var(--destructive)' : 'var(--success)')}
            className="space-y-1 bg-card p-3"
            data-metric={metric}
        >
            <dt className="flex items-start justify-between gap-1 text-xs text-muted-foreground">
                <span className="flex min-w-0 items-start gap-1.5">
                    <Icon
                        aria-hidden
                        className="size-3.5 shrink-0 text-(--tone)"
                    />
                    {label}
                </span>
                <SourceBadge source={source} compact />
            </dt>
            <dd
                className={cn(
                    'text-lg font-semibold tabular-nums',
                    bad && 'text-destructive',
                )}
            >
                {children}
            </dd>
        </div>
    );
}

function Quality({
    a,
    counts,
}: {
    a: CampaignAnalytics;
    counts: Record<string, number>;
}) {
    const t = useT();
    const { number: n, percent: pct } = useNumbers();
    const formatDateTime = useFormatDateTime();
    const delivered = counts.a_delivered ?? 0;
    const optOut = delivered > 0 ? (counts.a_opted_out ?? 0) / delivered : null;
    return (
        <div className="space-y-4">
            <Alert>
                <AlertDescription>
                    {t('analytics.quality.noSpamReports')}
                </AlertDescription>
            </Alert>
            <dl className="grid gap-3 sm:grid-cols-3">
                {(
                    [
                        ['numberQuality', a.number_quality, Phone],
                        ['templateStatus', a.template_status, CheckCheck],
                        ['templateQuality', a.template_quality, ShieldCheck],
                    ] as const
                ).map(([k, v, icon]) => (
                    <ToneCard key={k} color={healthColor(v)}>
                        <dt className="flex items-center gap-2 text-sm font-medium">
                            <ToneIcon icon={icon} />
                            <span className="min-w-0 flex-1">
                                {t(`analytics.quality.${k}`)}
                            </span>
                            <SourceBadge source="meta" compact />
                        </dt>
                        <dd className="mt-2 text-xl font-bold">
                            {metaValueLabel(t, v)}
                        </dd>
                    </ToneCard>
                ))}
            </dl>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
                {(['err_131048', 'err_131049', 'err_131050'] as const).map(
                    (k) => (
                        <Signal
                            key={k}
                            metric={k}
                            icon={TriangleAlert}
                            label={t(`analytics.metrics.${k}`)}
                            source="meta"
                            bad={(counts[`a_${k}`] ?? 0) > 0}
                        >
                            {n(counts[`a_${k}`] ?? 0)}
                        </Signal>
                    ),
                )}
                <Signal
                    icon={LogOut}
                    label={t('analytics.quality.optOutRate')}
                    source="system"
                    bad={(optOut ?? 0) >= 0.02}
                >
                    {pct(optOut)}
                </Signal>
            </dl>
            <Panel title={t('analytics.quality.timeline')}>
                {a.timeline.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('analytics.quality.noEvents')}
                    </p>
                ) : (
                    <ol className="space-y-3 border-l-2 border-primary/30 pl-4 text-sm">
                        {a.timeline.map((e, i) => (
                            <li
                                key={i}
                                className="relative flex flex-col gap-x-3 before:absolute before:top-1.5 before:-left-5.25 before:size-2 before:rounded-full before:bg-primary sm:flex-row"
                            >
                                <span className="w-40 shrink-0 text-muted-foreground tabular-nums">
                                    {formatDateTime(e.occurred_at)}
                                </span>
                                <span>{eventText(t, e.kind, e.payload)}</span>
                            </li>
                        ))}
                    </ol>
                )}
            </Panel>
        </div>
    );
}

const DIMENSIONS = [
    'group',
    'segment',
    'tag',
    'contact_type',
    'attribute',
] as const;
type Dimension = (typeof DIMENSIONS)[number];

function Breakdowns({ campaignId }: { campaignId: string }) {
    const t = useT();
    const { number: n, amount: money } = useNumbers();
    const [dim, setDim] = useState<Dimension>('tag');
    const [attrKey, setAttrKey] = useState('');
    const [rows, setRows] = useState<BreakdownBucket[] | null>(null);
    const [pending, startTransition] = useTransition();
    const load = (d: Dimension, key: string) =>
        startTransition(async () => {
            if (d === 'attribute' && !key.trim()) {
                setRows([]);
                return;
            }
            const r = await loadBreakdownAction(campaignId, d, key);
            if (notify(r)) setRows(r.data);
        });
    useEffect(() => {
        load('tag', '');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [campaignId]);
    const chart: ChartConfig = {
        delivered: {
            label: t('analytics.breakdown.delivered'),
            color: toneOf('delivered').color,
        },
        read: {
            label: t('analytics.breakdown.read'),
            color: toneOf('read').color,
        },
        replied: {
            label: t('analytics.breakdown.replied'),
            color: toneOf('replied').color,
        },
    };
    const label = (b: BreakdownBucket) =>
        b.label || t('analytics.breakdown.none');
    const data = (rows ?? []).slice(0, 12).map((b) => ({
        name: label(b).length > 16 ? `${label(b).slice(0, 15)}…` : label(b),
        delivered: b.delivered,
        read: b.read,
        replied: b.replied,
    }));
    return (
        <div className="space-y-4" data-testid="breakdowns">
            <div className="flex flex-wrap items-end gap-2">
                <Tabs
                    value={dim}
                    onValueChange={(v) => {
                        setDim(v as Dimension);
                        load(v as Dimension, attrKey);
                    }}
                >
                    <TabsList className="h-auto! flex-wrap justify-start">
                        {DIMENSIONS.map((d) => (
                            <TabsTrigger key={d} value={d}>
                                {t(`analytics.breakdown.${d}`)}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
                {dim === 'attribute' && (
                    <form
                        className="flex gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            load('attribute', attrKey);
                        }}
                    >
                        <Input
                            value={attrKey}
                            onChange={(e) => setAttrKey(e.target.value)}
                            placeholder={t('analytics.breakdown.attributeKey')}
                            className="w-48"
                            maxLength={100}
                        />
                        <Button type="submit" variant="outline">
                            {t('analytics.breakdown.show')}
                        </Button>
                    </form>
                )}
                {pending && <Spinner />}
            </div>
            {rows && rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('analytics.breakdown.empty')}
                </p>
            ) : (
                rows && (
                    <>
                        <ChartContainer
                            config={chart}
                            className="aspect-auto h-56 w-full"
                            role="img"
                            aria-label={t(`analytics.breakdown.${dim}`)}
                        >
                            <BarChart
                                data={data}
                                margin={{ left: 0, right: 8 }}
                                accessibilityLayer={false}
                            >
                                <CartesianGrid vertical={false} />
                                <XAxis
                                    dataKey="name"
                                    tickLine={false}
                                    axisLine={false}
                                    interval={0}
                                    fontSize={11}
                                />
                                <YAxis
                                    tickLine={false}
                                    axisLine={false}
                                    allowDecimals={false}
                                    width={40}
                                />
                                <ChartTooltip
                                    content={<ChartTooltipContent />}
                                />
                                <ChartLegend content={<ChartLegendContent />} />
                                {(
                                    ['delivered', 'read', 'replied'] as const
                                ).map((k) => (
                                    <ChartBar
                                        key={k}
                                        dataKey={k}
                                        maxBarSize={40}
                                        fill={`var(--color-${k})`}
                                        radius={[4, 4, 0, 0]}
                                    />
                                ))}
                            </BarChart>
                        </ChartContainer>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>
                                        {t('analytics.breakdown.name')}
                                    </TableHead>
                                    {(
                                        [
                                            'recipients',
                                            'sent',
                                            'delivered',
                                            'read',
                                            'replied',
                                            'positive',
                                            'negative',
                                            'opted_out',
                                            'cost',
                                        ] as const
                                    ).map((k) => (
                                        <TableHead
                                            key={k}
                                            className="text-right"
                                        >
                                            {t(`analytics.breakdown.${k}`)}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((b) => (
                                    <TableRow key={b.key} data-bucket={b.label}>
                                        <TableCell>{label(b)}</TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {n(b.recipients)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {n(b.sent)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {n(b.delivered)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {n(b.read)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {n(b.replied)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {n(b.positive)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {n(b.negative)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {n(b.opted_out)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {money(b.cost)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </>
                )
            )}
        </div>
    );
}

const RATE_METRICS = new Set([
    'sent_rate',
    'delivery_rate',
    'read_rate',
    'reply_rate',
    'positive_rate',
    'opt_out_rate',
]);

function fmtMetric(
    t: Translate,
    { number, percent }: Numbers,
    metric: string,
    v: number | null | undefined,
): string {
    if (v == null) return '—';
    if (RATE_METRICS.has(metric)) return percent(v);
    if (metric === 'duration_seconds') {
        const h = Math.floor(v / 3600);
        const m = Math.round((v % 3600) / 60);
        return h > 0
            ? t('common.duration.hoursMinutes', { h, m })
            : t('common.duration.minutes', { n: m });
    }
    return number(v, metric === 'cost' ? 4 : undefined);
}

/** Metrics where more than forecast is good or bad; the others stay plain. */
const MORE_IS_GOOD = new Set([
    'sent',
    'delivered',
    'read',
    'replied',
    'positive',
    'sent_rate',
    'delivery_rate',
    'read_rate',
    'reply_rate',
    'positive_rate',
]);
const MORE_IS_BAD = new Set([
    'blocked',
    'negative',
    'opted_out',
    'opt_out_rate',
    'cost',
]);

function deltaClass(metric: string, delta: number | null | undefined) {
    if (!delta) return 'text-muted-foreground';
    if (!MORE_IS_GOOD.has(metric) && !MORE_IS_BAD.has(metric)) return undefined;
    return delta > 0 === MORE_IS_GOOD.has(metric)
        ? 'text-success'
        : 'text-destructive';
}

export function ForecastVsActualView({
    f,
    priced,
    unpriced,
}: {
    f: ForecastVsActual;
    /** Messages of the campaign with and without a price. */
    priced: number;
    unpriced: number;
}) {
    const t = useT();
    const numbers = useNumbers();
    const formatDateTime = useFormatDateTime();
    const forecastCost = f.forecast?.cost;
    /** Whether each side of the cost row has prices for everyone. */
    const cost = {
        forecast: costState(
            (forecastCost?.priced ?? 0) + (forecastCost?.free ?? 0),
            forecastCost?.not_in_rate_card ?? 0,
        ),
        actual: costState(priced, unpriced),
    };
    const cell = (
        metric: string,
        side: 'forecast' | 'actual',
        v: number | null | undefined,
    ) => {
        const text = fmtMetric(t, numbers, metric, v);
        if (metric !== 'cost' || v == null || cost[side] === 'exact')
            return text;
        return cost[side] === 'unknown'
            ? t('analytics.cost.unknown')
            : t('analytics.cost.atLeast', { amount: text });
    };
    if (!f.forecast) {
        return (
            <p className="text-sm text-muted-foreground">
                {t('analytics.fva.none')}
            </p>
        );
    }
    return (
        <div className="space-y-3" data-testid="forecast-vs-actual">
            <p className="text-sm text-muted-foreground">
                {f.final ? t('analytics.fva.final') : t('analytics.fva.live')}{' '}
                {f.stored_at &&
                    t('analytics.fva.storedAt', {
                        date: formatDateTime(f.stored_at),
                    })}
            </p>
            {f.forecast.rates.status !== 'ok' && (
                <p className="text-sm text-muted-foreground">
                    {t('analytics.fva.insufficient')}
                </p>
            )}
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>{t('analytics.fva.metric')}</TableHead>
                        <TableHead className="text-right">
                            {t('analytics.fva.forecast')}
                        </TableHead>
                        <TableHead className="text-right">
                            {t('analytics.fva.actual')}
                        </TableHead>
                        <TableHead className="text-right">
                            {t('analytics.fva.delta')}
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {f.metrics.map((m) => (
                        <TableRow key={m.metric} data-metric={m.metric}>
                            <TableCell>
                                {t(
                                    `analytics.fva.names.${m.metric}` as MessageKey,
                                )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                                {cell(m.metric, 'forecast', m.forecast)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                                {cell(m.metric, 'actual', m.actual)}
                            </TableCell>
                            <TableCell
                                className={cn(
                                    'text-right font-medium tabular-nums',
                                    // Half a campaign is not worse yet.
                                    f.final && deltaClass(m.metric, m.delta),
                                )}
                            >
                                {m.delta == null
                                    ? '—'
                                    : `${m.delta > 0 ? '+' : ''}${fmtMetric(t, numbers, m.metric, m.delta)}${m.delta_pct != null ? ` (${m.delta_pct > 0 ? '+' : ''}${numbers.percent(m.delta_pct / 100)})` : ''}`}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}

function Reports({ campaignId }: { campaignId: string }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const { guard } = useReauth();
    const [list, setList] = useState<CampaignExport[] | null>(null);
    const [pending, startTransition] = useTransition();
    const refresh = useCallback(async () => {
        const r = await listExportsAction(campaignId);
        if (r.ok) setList(r.data);
    }, [campaignId]);
    useEffect(() => {
        let cancelled = false;
        listExportsAction(campaignId).then((r) => {
            if (!cancelled && r.ok) setList(r.data);
        });
        return () => {
            cancelled = true;
        };
    }, [campaignId]);
    // While something is being prepared, look again now and then.
    const busy = list?.some(
        (e) => e.status === 'queued' || e.status === 'running',
    );
    useEffect(() => {
        if (!busy) return;
        const id = setTimeout(() => void refresh(), 3000);
        return () => clearTimeout(id);
    }, [busy, list, refresh]);
    const request = (kind: 'recipients' | 'report', format: 'xlsx' | 'pdf') =>
        startTransition(async () => {
            const r = await guard(() =>
                createExportAction(campaignId, { kind, format }),
            );
            if (notify(r)) {
                const { toast } = await import('sonner');
                toast.success(t('analytics.reports.queued'));
                await refresh();
            }
        });
    return (
        <div className="space-y-4" data-testid="reports">
            <p className="text-sm text-muted-foreground">
                {t('analytics.reports.description')}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
                {(
                    [
                        [
                            'pdf',
                            'pdfHint',
                            FileText,
                            'var(--primary)',
                            'report',
                            'pdf',
                        ],
                        [
                            'xlsx',
                            'xlsxHint',
                            FileSpreadsheet,
                            'var(--success)',
                            'report',
                            'xlsx',
                        ],
                        [
                            'recipientsXlsx',
                            'recipientsHint',
                            Users,
                            'var(--chart-5)',
                            'recipients',
                            'xlsx',
                        ],
                    ] as const
                ).map(([label, hint, icon, color, kind, format]) => (
                    <button
                        key={label}
                        type="button"
                        style={toneStyle(color)}
                        disabled={pending}
                        onClick={() => request(kind, format)}
                        className="flex items-start gap-3 rounded-xl border border-(--tone)/25 bg-(--tone)/5 p-4 text-left transition-colors outline-none hover:bg-(--tone)/12 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
                    >
                        <ToneIcon icon={icon} />
                        <span className="min-w-0 space-y-0.5">
                            <span className="block text-sm font-semibold">
                                {t(`analytics.reports.${label}`)}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                                {t(`analytics.reports.${hint}`)}
                            </span>
                        </span>
                    </button>
                ))}
            </div>
            <div className="flex justify-end">
                <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void refresh()}
                >
                    <RefreshCw /> {t('analytics.reports.refresh')}
                </Button>
            </div>
            {list && list.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    {t('analytics.reports.empty')}
                </p>
            )}
            {list && list.length > 0 && (
                <Table>
                    <TableBody>
                        {list.map((e) => (
                            <TableRow key={e.id} data-export-status={e.status}>
                                <TableCell>
                                    {t(`analytics.reports.kind.${e.kind}`)} ·{' '}
                                    {e.format.toUpperCase()}
                                </TableCell>
                                <TableCell className="text-muted-foreground">
                                    {formatDateTime(e.created_at)}
                                </TableCell>
                                <TableCell>
                                    <Badge variant="outline">
                                        {t(
                                            `analytics.reports.status.${e.status}`,
                                        )}
                                    </Badge>
                                    {e.error && (
                                        <span className="ml-2 text-xs text-destructive">
                                            {e.error}
                                        </span>
                                    )}
                                </TableCell>
                                <TableCell className="text-right">
                                    {e.status === 'done' && (
                                        <Button
                                            asChild
                                            size="sm"
                                            variant="outline"
                                        >
                                            <a
                                                href={`/bff/campaigns/${campaignId}/exports/${e.id}`}
                                                download={
                                                    e.filename ?? undefined
                                                }
                                            >
                                                <Download />{' '}
                                                {t(
                                                    'analytics.reports.download',
                                                )}
                                            </a>
                                        </Button>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>
    );
}
