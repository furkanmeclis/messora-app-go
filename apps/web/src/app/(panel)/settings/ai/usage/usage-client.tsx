'use client';

import { useRouter } from 'next/navigation';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
    Activity,
    AlertTriangle,
    Coins,
    MessageSquareText,
    Repeat,
    Sparkles,
    Timer,
    Wallet,
    XCircle,
    type LucideIcon,
} from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useFormatDate } from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
    type ChartConfig,
} from '@/components/ui/chart';
import { Segmented } from '@/components/ui/segmented';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { SYSTEM_AI_KEY } from '@/lib/ai-model';
import { formatCredits } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { RANGES, type Range } from './ranges';

type Summary = Schemas['AIUsageSummary'];
type Group = Schemas['AIUsageGroup'];

/** Dollar amounts and response times in the panel's language. */
function useUsageFormat() {
    const locale = intlLocale(useLocale());
    const { number } = useNumbers();
    const t = useT();
    const usd = (v: string | number) => {
        const x = Number(v);
        return new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: 'USD',
            currencyDisplay: 'narrowSymbol',
            minimumFractionDigits: 2,
            maximumFractionDigits: x !== 0 && Math.abs(x) < 0.01 ? 6 : 2,
        }).format(x);
    };
    const ms = (v: number) =>
        v >= 1000
            ? t('common.duration.seconds', { n: number(v / 1000, 1) })
            : `${Math.round(v)} ms`;
    return { usd, ms };
}

function Kpi({
    icon: Icon,
    label,
    value,
    hint,
    tone,
    testId,
}: {
    icon: LucideIcon;
    label: string;
    value: string;
    hint?: string;
    tone?: 'warn' | 'bad';
    testId?: string;
}) {
    return (
        <Card className="gap-2 py-4" data-testid={testId}>
            <CardContent className="space-y-2 px-4">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                        {label}
                    </span>
                    <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-3.5" />
                    </span>
                </div>
                <p
                    className={cn(
                        'text-2xl font-semibold tabular-nums',
                        tone === 'warn' && 'text-amber-600 dark:text-amber-400',
                        tone === 'bad' && 'text-destructive',
                    )}
                >
                    {value}
                </p>
                {hint && (
                    <p className="text-xs text-muted-foreground">{hint}</p>
                )}
            </CardContent>
        </Card>
    );
}

/** A group's tokens; null when all its requests went to Messora AI. */
function tokensOf(g: Group): number | null {
    return g.input_tokens === null
        ? null
        : g.input_tokens + (g.output_tokens ?? 0) + (g.cached_tokens ?? 0);
}

/**
 * Every day from `from` to today (UTC), with the cost (own keys) and the AI
 * credits (Messora AI) of the day or 0.
 */
function days(from: string, groups: Group[]) {
    const byDay = new Map(groups.map((g) => [g.key, g]));
    const out: { key: string; cost: number; credits: number }[] = [];
    const d = new Date(from);
    d.setUTCHours(0, 0, 0, 0);
    const end = new Date();
    for (let i = 0; d <= end && i < 400; i++) {
        const key = d.toISOString().slice(0, 10);
        const g = byDay.get(key);
        out.push({
            key,
            cost: Number(g?.cost ?? 0),
            credits: g?.credits ?? 0,
        });
        d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
}

function DailyChart({
    title,
    hint,
    label,
    data,
    dataKey,
    format,
    testId,
}: {
    title: string;
    hint: string;
    label: string;
    data: { label: string; cost: number; credits: number }[];
    dataKey: 'cost' | 'credits';
    format: (v: number) => string;
    testId: string;
}) {
    const config: ChartConfig = {
        [dataKey]: { label, color: 'var(--chart-1)' },
    };
    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
                <CardDescription>{hint}</CardDescription>
            </CardHeader>
            <CardContent>
                <ChartContainer
                    config={config}
                    className="aspect-auto h-64 w-full"
                    data-testid={testId}
                >
                    <BarChart data={data} margin={{ left: -8, right: 8 }}>
                        <CartesianGrid vertical={false} />
                        <XAxis
                            dataKey="label"
                            tickLine={false}
                            axisLine={false}
                            minTickGap={24}
                        />
                        <YAxis
                            tickLine={false}
                            axisLine={false}
                            width={56}
                            tickFormatter={format}
                        />
                        <ChartTooltip
                            content={
                                <ChartTooltipContent
                                    formatter={(v) => format(Number(v))}
                                />
                            }
                        />
                        <Bar
                            dataKey={dataKey}
                            fill={`var(--color-${dataKey})`}
                            radius={[4, 4, 0, 0]}
                        />
                    </BarChart>
                </ChartContainer>
            </CardContent>
        </Card>
    );
}

function GroupTable({
    title,
    rows,
    storageKey,
    label,
    own,
    system,
    testId,
}: {
    title: string;
    rows: Group[];
    storageKey: string;
    label: (g: Group) => string;
    /** The period has requests with the company's own keys. */
    own: boolean;
    /** The period has requests of Messora AI. */
    system: boolean;
    testId: string;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const { number: n } = useNumbers();
    const { usd, ms } = useUsageFormat();
    const ownColumns: ClientColumn<Group>[] = [
        {
            id: 'tokens',
            header: t('ai.usage.columns.tokens'),
            cell: (g) => {
                const tokens = tokensOf(g);
                return (
                    <span className="tabular-nums">
                        {tokens === null ? '—' : n(tokens)}
                    </span>
                );
            },
            sortValue: (g) => tokensOf(g) ?? -1,
        },
        {
            id: 'cost',
            header: t('ai.usage.columns.cost'),
            cell: (g) => (
                <span className="tabular-nums">
                    {g.cost === null ? '—' : usd(g.cost)}
                </span>
            ),
            sortValue: (g) => Number(g.cost ?? -1),
        },
    ];
    const systemColumns: ClientColumn<Group>[] = [
        {
            id: 'credits',
            header: t('ai.usage.columns.credits'),
            cell: (g) => (
                <span className="tabular-nums">
                    {g.credits > 0 ? formatCredits(g.credits, locale) : '—'}
                </span>
            ),
            sortValue: (g) => g.credits,
        },
    ];
    const columns: ClientColumn<Group>[] = [
        {
            id: 'name',
            header: t('ai.usage.columns.name'),
            hideable: false,
            cell: (g) => <span className="font-medium">{label(g)}</span>,
            sortValue: (g) => label(g),
        },
        {
            id: 'requests',
            header: t('ai.usage.columns.requests'),
            cell: (g) => <span className="tabular-nums">{n(g.requests)}</span>,
            sortValue: (g) => g.requests,
        },
        ...(system ? systemColumns : []),
        ...(own ? ownColumns : []),
        {
            id: 'failed',
            header: t('ai.usage.columns.failed'),
            cell: (g) => <span className="tabular-nums">{n(g.failed)}</span>,
            sortValue: (g) => g.failed,
        },
        {
            id: 'latency',
            header: t('ai.usage.columns.latency'),
            cell: (g) => (
                <span className="tabular-nums">{ms(g.avg_latency_ms)}</span>
            ),
            sortValue: (g) => g.avg_latency_ms,
            defaultHidden: true,
        },
    ];
    return (
        <section className="space-y-3" data-testid={testId}>
            <h2 className="text-base font-semibold">{title}</h2>
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(g) => g.key || '-'}
                storageKey={storageKey}
                initialSort={own ? '-cost' : '-credits'}
                pageSize={10}
                empty={
                    <p className="py-6 text-center text-sm text-muted-foreground">
                        {t('ai.usage.empty')}
                    </p>
                }
            />
        </section>
    );
}

/**
 * Settings → AI → Usage: KPIs, the days and the breakdowns. Tokens and cost
 * are those of the company's own keys; Messora AI is counted in AI credits.
 */
export function UsageClient({
    range,
    from,
    summary,
    byModel,
    byProvider,
    byCampaign,
    byPurpose,
    routing = null,
}: {
    range: Range;
    from: string;
    summary: Summary;
    byModel: Group[];
    byProvider: Group[];
    byCampaign: Group[];
    byPurpose: Group[];
    /** Departments mode: AI routing calls by the department they named. */
    routing?: Summary | null;
}) {
    const t = useT();
    const { number: n, percent } = useNumbers();
    const { usd, ms } = useUsageFormat();
    const locale = intlLocale(useLocale());
    const router = useRouter();
    const formatDate = useFormatDate();
    const s = summary.totals;
    const b = summary.budget;
    // A period without requests shows credits: no cost of own keys yet.
    const own = s.requests > 0 && s.cost !== null;
    const system =
        !own ||
        s.credits > 0 ||
        byProvider.some((g) => g.key === SYSTEM_AI_KEY);
    const credits = (v: number) => formatCredits(v, locale);
    const groupLabel = (g: Group) =>
        g.key === SYSTEM_AI_KEY ? t('ai.system.name') : g.label;
    const daily = days(from, summary.groups).map((d) => ({
        ...d,
        label: formatDate(`${d.key}T12:00:00Z`).replace(
            /\.\d{4}$|\/\d{4}$|, \d{4}$/,
            '',
        ),
    }));
    const rate = summary.handoff_rate;
    const budgetHint = b.limit
        ? t('ai.usage.budgetSpent', {
              spent: usd(b.spent),
              limit: usd(b.limit),
          })
        : t('ai.usage.budgetNone');

    return (
        <div className="space-y-6" data-testid="ai-usage">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-lg font-semibold">
                        {t('ai.usage.title')}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        {t('ai.usage.description')}
                    </p>
                </div>
                <Segmented
                    aria-label={t('ai.usage.range')}
                    value={range}
                    options={RANGES.map((r) => ({
                        value: r,
                        label: t(`ai.usage.ranges.${r}`),
                    }))}
                    onValueChange={(r) =>
                        router.push(`/settings/ai/usage?range=${r}`)
                    }
                />
            </div>

            {b.exceeded && (
                <Alert variant="destructive" data-testid="ai-budget-exceeded">
                    <AlertTriangle />
                    <AlertDescription>
                        {t('ai.usage.budgetExceeded')}
                    </AlertDescription>
                </Alert>
            )}

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi
                    icon={Activity}
                    label={t('ai.usage.requests')}
                    value={n(s.requests)}
                    hint={`${t('ai.usage.replies')}: ${n(s.replies)}`}
                    testId="ai-usage-requests"
                />
                {system && (
                    <Kpi
                        icon={Sparkles}
                        label={t('ai.usage.credits')}
                        value={credits(s.credits)}
                        hint={t('ai.usage.creditsHint')}
                        testId="ai-usage-credits"
                    />
                )}
                {own && (
                    <>
                        <Kpi
                            icon={MessageSquareText}
                            label={t('ai.usage.tokens')}
                            value={n(
                                (s.input_tokens ?? 0) +
                                    (s.output_tokens ?? 0) +
                                    (s.cached_tokens ?? 0),
                            )}
                            hint={t('ai.usage.tokensHint', {
                                input: n(s.input_tokens ?? 0),
                                output: n(s.output_tokens ?? 0),
                                cached: n(s.cached_tokens ?? 0),
                            })}
                            testId="ai-usage-tokens"
                        />
                        <Kpi
                            icon={Coins}
                            label={t('ai.usage.cost')}
                            value={usd(s.cost ?? 0)}
                            testId="ai-usage-cost"
                        />
                    </>
                )}
                {(own || b.limit) && (
                    <Kpi
                        icon={Wallet}
                        label={t('ai.usage.budget')}
                        value={usd(b.spent)}
                        hint={budgetHint}
                        tone={b.exceeded ? 'bad' : undefined}
                    />
                )}
                <Kpi
                    icon={XCircle}
                    label={t('ai.usage.failed')}
                    value={n(s.failed)}
                    tone={s.failed > 0 ? 'warn' : undefined}
                />
                <Kpi
                    icon={Timer}
                    label={t('ai.usage.latency')}
                    value={ms(s.avg_latency_ms)}
                />
                <Kpi
                    icon={Repeat}
                    label={t('ai.usage.handoffRate')}
                    value={percent(rate)}
                    hint={t('ai.usage.handoffHint', {
                        escalations: n(summary.escalations),
                        conversations: n(summary.ai_conversations),
                    })}
                />
            </div>

            <div
                className={cn('grid gap-6', own && system && 'xl:grid-cols-2')}
            >
                {system && (
                    <DailyChart
                        title={t('ai.usage.dailyCredits')}
                        hint={t('ai.usage.dailyCreditsHint')}
                        label={t('ai.usage.credits')}
                        data={daily}
                        dataKey="credits"
                        format={credits}
                        testId="ai-usage-credits-chart"
                    />
                )}
                {own && (
                    <DailyChart
                        title={t('ai.usage.dailyCost')}
                        hint={t('ai.usage.dailyCostHint')}
                        label={t('ai.usage.cost')}
                        data={daily}
                        dataKey="cost"
                        format={usd}
                        testId="ai-usage-chart"
                    />
                )}
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
                <GroupTable
                    title={t('ai.usage.byModel')}
                    rows={byModel}
                    storageKey="ai-usage-model"
                    own={own}
                    system={system}
                    label={groupLabel}
                    testId="ai-usage-by-model"
                />
                <GroupTable
                    title={t('ai.usage.byProvider')}
                    rows={byProvider}
                    storageKey="ai-usage-provider"
                    own={own}
                    system={system}
                    label={groupLabel}
                    testId="ai-usage-by-provider"
                />
                <GroupTable
                    title={t('ai.usage.byCampaign')}
                    rows={byCampaign}
                    storageKey="ai-usage-campaign"
                    own={own}
                    system={system}
                    label={(g) =>
                        g.key === '' ? t('ai.usage.outsideCampaigns') : g.label
                    }
                    testId="ai-usage-by-campaign"
                />
                <GroupTable
                    title={t('ai.usage.byPurpose')}
                    rows={byPurpose}
                    storageKey="ai-usage-purpose"
                    own={own}
                    system={system}
                    label={(g) =>
                        g.key in PURPOSES
                            ? t(`ai.usage.purposes.${g.key as Purpose}`)
                            : g.key
                    }
                    testId="ai-usage-by-purpose"
                />
            </div>
            {routing && routing.totals.requests > 0 && (
                <div className="space-y-2" data-testid="ai-usage-routing">
                    <p className="text-sm text-muted-foreground">
                        {t('ai.usage.routingLine', {
                            n: n(routing.totals.requests),
                            unsure: n(routing.totals.unsure_count),
                        })}
                    </p>
                    <GroupTable
                        title={t('ai.usage.byDepartment')}
                        rows={routing.groups}
                        storageKey="ai-usage-department"
                        own={own}
                        system={system}
                        label={(g) =>
                            g.key === '' ? t('ai.usage.noDepartment') : g.label
                        }
                        testId="ai-usage-by-department"
                    />
                </div>
            )}
            {own && (
                <p className="text-xs text-muted-foreground">
                    {t('ai.usage.otherCurrency')}
                </p>
            )}
        </div>
    );
}

const PURPOSES = {
    reply: 1,
    suggest: 1,
    classify: 1,
    extract: 1,
    summarize: 1,
    automation: 1,
    test: 1,
    assistant: 1,
    route: 1,
} as const;
type Purpose = keyof typeof PURPOSES;
