'use client';

import { useRouter } from 'next/navigation';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
    Activity,
    Repeat,
    Sparkles,
    Timer,
    XCircle,
    type LucideIcon,
} from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useFormatDate } from '@/components/display-preferences';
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
import { formatCredits } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { RANGES, type Range } from './ranges';

type Summary = Schemas['AIUsageSummary'];
type Group = Schemas['AIUsageGroup'];

/** Response times in the panel's language. */
function useMs() {
    const { number } = useNumbers();
    const t = useT();
    return (v: number) =>
        v >= 1000
            ? t('common.duration.seconds', { n: number(v / 1000, 1) })
            : `${Math.round(v)} ms`;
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

/** Every day from `from` to today (UTC) with the day's AI credits, or 0. */
function days(from: string, groups: Group[]) {
    const byDay = new Map(groups.map((g) => [g.key, g]));
    const out: { key: string; credits: number }[] = [];
    const d = new Date(from);
    d.setUTCHours(0, 0, 0, 0);
    const end = new Date();
    for (let i = 0; d <= end && i < 400; i++) {
        const key = d.toISOString().slice(0, 10);
        out.push({ key, credits: byDay.get(key)?.credits ?? 0 });
        d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
}

function DailyChart({
    title,
    hint,
    label,
    data,
    format,
    testId,
}: {
    title: string;
    hint: string;
    label: string;
    data: { label: string; credits: number }[];
    format: (v: number) => string;
    testId: string;
}) {
    const config: ChartConfig = {
        credits: { label, color: 'var(--chart-1)' },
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
                    role="img"
                    aria-label={title}
                    data-testid={testId}
                >
                    <BarChart
                        data={data}
                        margin={{ left: -8, right: 8 }}
                        accessibilityLayer={false}
                    >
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
                            dataKey="credits"
                            fill="var(--color-credits)"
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
    testId,
}: {
    title: string;
    rows: Group[];
    storageKey: string;
    label: (g: Group) => string;
    testId: string;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const { number: n } = useNumbers();
    const ms = useMs();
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
                initialSort="-credits"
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
 * Settings → AI → Usage: KPIs, the days and the breakdowns, in requests and
 * AI credits. Models, tokens and money are never shown.
 */
export function UsageClient({
    range,
    from,
    summary,
    byCampaign,
    byPurpose,
    routing = null,
}: {
    range: Range;
    from: string;
    summary: Summary;
    byCampaign: Group[];
    byPurpose: Group[];
    /** Departments mode: AI routing calls by the department they named. */
    routing?: Summary | null;
}) {
    const t = useT();
    const { number: n, percent } = useNumbers();
    const ms = useMs();
    const locale = intlLocale(useLocale());
    const router = useRouter();
    const formatDate = useFormatDate();
    const s = summary.totals;
    const credits = (v: number) => formatCredits(v, locale);
    const daily = days(from, summary.groups).map((d) => ({
        ...d,
        label: formatDate(`${d.key}T12:00:00Z`).replace(
            /\.\d{4}$|\/\d{4}$|, \d{4}$/,
            '',
        ),
    }));
    const rate = summary.handoff_rate;
    const reply = byPurpose.find((g) => g.key === 'reply');

    return (
        <div className="space-y-6" data-testid="ai-usage">
            <div className="flex flex-wrap items-center justify-end gap-3">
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

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi
                    icon={Activity}
                    label={t('ai.usage.requests')}
                    value={n(s.requests)}
                    hint={`${t('ai.usage.replies')}: ${n(s.replies)}`}
                    testId="ai-usage-requests"
                />
                <Kpi
                    icon={Sparkles}
                    label={t('ai.usage.credits')}
                    value={credits(s.credits)}
                    hint={
                        reply && reply.requests > 0
                            ? t('ai.usage.perReply', {
                                  credits: credits(
                                      reply.credits / reply.requests,
                                  ),
                              })
                            : t('ai.usage.creditsHint')
                    }
                    testId="ai-usage-credits"
                />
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

            <DailyChart
                title={t('ai.usage.dailyCredits')}
                hint={t('ai.usage.dailyCreditsHint')}
                label={t('ai.usage.credits')}
                data={daily}
                format={credits}
                testId="ai-usage-credits-chart"
            />

            <div className="grid gap-6 xl:grid-cols-2">
                <GroupTable
                    title={t('ai.usage.byCampaign')}
                    rows={byCampaign}
                    storageKey="ai-usage-campaign"
                    label={(g) =>
                        g.key === '' ? t('ai.usage.outsideCampaigns') : g.label
                    }
                    testId="ai-usage-by-campaign"
                />
                <GroupTable
                    title={t('ai.usage.byPurpose')}
                    rows={byPurpose}
                    storageKey="ai-usage-purpose"
                    label={(g) =>
                        g.key in PURPOSES
                            ? t(`ai.usage.purposes.${g.key as Purpose}`)
                            : g.key
                    }
                    testId="ai-usage-by-purpose"
                />
            </div>
            <HandoffReasons rows={summary.escalation_reasons ?? []} />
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
                        label={(g) =>
                            g.key === '' ? t('ai.usage.noDepartment') : g.label
                        }
                        testId="ai-usage-by-department"
                    />
                </div>
            )}
        </div>
    );
}

const REASONS = [
    'customer_request',
    'no_answer',
    'low_confidence',
    'critical_intent',
    'unauthorized_action',
    'window_closed',
    'ai_error',
    'ai_budget',
    'ai_credits',
    'profile_complete',
    'extension_inactive',
] as const;

/** Why the AI handed conversations over, most frequent first. */
function HandoffReasons({ rows }: { rows: Schemas['AIEscalationReason'][] }) {
    const t = useT();
    const { number: n } = useNumbers();
    const total = rows.reduce((s, r) => s + r.count, 0);
    return (
        <section className="space-y-3" data-testid="ai-usage-reasons">
            <h2 className="text-base font-semibold">
                {t('ai.usage.handoffReasons')}
            </h2>
            {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('ai.usage.handoffReasonsEmpty')}
                </p>
            ) : (
                <ul className="divide-y rounded-xl border bg-card">
                    {rows.map((r) => {
                        const known = REASONS.find((x) => x === r.reason);
                        return (
                            <li
                                key={r.reason}
                                className="flex items-center justify-between gap-4 px-4 py-2 text-sm"
                            >
                                <span>
                                    {known
                                        ? t(`inbox.ai.reasons.${known}`)
                                        : r.reason}
                                </span>
                                <span className="text-muted-foreground tabular-nums">
                                    {n(r.count)} ·{' '}
                                    {Math.round((r.count / total) * 100)}%
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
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
    auto_reply: 1,
} as const;
type Purpose = keyof typeof PURPOSES;
