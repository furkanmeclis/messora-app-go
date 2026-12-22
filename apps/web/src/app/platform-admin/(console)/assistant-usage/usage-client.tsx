'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bot } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { formatCredits } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { EmptyState } from '../admin-table';

type Row = Schemas['PlatformAssistantUsage'];

/** The period of the report (URL parameter days), in the filter bar. */
export function PeriodLinks({
    days,
    periods,
}: {
    days: number;
    periods: number[];
}) {
    const t = useT();
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {periods.map((p) => (
                <Button
                    key={p}
                    asChild
                    size="sm"
                    variant={p === days ? 'default' : 'outline'}
                >
                    <Link href={`/assistant-usage?days=${p}`}>
                        {t('assistant.admin.days', { count: p })}
                    </Link>
                </Button>
            ))}
        </div>
    );
}

/** Turns, tool calls, tokens and credits of the assistant per workspace. */
export function AssistantUsageTable({ rows }: { rows: Row[] }) {
    const t = useT();
    const router = useRouter();
    const { number: n, amount } = useNumbers();
    const locale = useLocale();
    const fmt = useFormatDateTime();
    const totals = rows.reduce(
        (a, r) => ({
            turns: a.turns + r.turns,
            credits: a.credits + r.credits,
            tools: a.tools + r.tool_calls,
        }),
        { turns: 0, credits: 0, tools: 0 },
    );
    return (
        <div className="grid gap-4" data-testid="assistant-usage">
            <div className="grid gap-3 sm:grid-cols-3">
                {[
                    [t('assistant.admin.cols.tenants'), n(rows.length)],
                    [t('assistant.admin.cols.turns'), n(totals.turns)],
                    [
                        t('assistant.admin.cols.credits'),
                        formatCredits(totals.credits, locale),
                    ],
                ].map(([label, value]) => (
                    <Card key={label} className="py-4">
                        <CardContent className="px-4">
                            <p className="text-xs text-muted-foreground">
                                {label}
                            </p>
                            <p className="text-2xl font-semibold tabular-nums">
                                {value}
                            </p>
                        </CardContent>
                    </Card>
                ))}
            </div>
            <ClientDataTable
                rows={rows}
                rowId={(r) => r.tenant.id}
                storageKey="admin:assistant-usage"
                initialSort="-credits"
                rowTestId="assistant-usage-row"
                onRowClick={(r) => router.push(`/tenants/${r.tenant.id}`)}
                searchText={(r) => `${r.tenant.name} ${r.tenant.slug}`}
                searchPlaceholder={t('assistant.admin.search')}
                empty={
                    <EmptyState
                        icon={<Bot />}
                        title={t('assistant.admin.empty')}
                    />
                }
                columns={[
                    {
                        id: 'tenant',
                        header: t('assistant.admin.cols.tenant'),
                        hideable: false,
                        sortValue: (r) => r.tenant.name,
                        cell: (r) => (
                            <Link
                                href={`/tenants/${r.tenant.id}`}
                                className="font-medium hover:underline"
                            >
                                {r.tenant.name}
                                <span className="ml-1.5 text-xs text-muted-foreground">
                                    {r.tenant.slug}
                                </span>
                            </Link>
                        ),
                    },
                    {
                        id: 'members',
                        header: t('assistant.admin.cols.members'),
                        sortValue: (r) => r.members,
                        cell: (r) => n(r.members),
                    },
                    {
                        id: 'turns',
                        header: t('assistant.admin.cols.turns'),
                        sortValue: (r) => r.turns,
                        cell: (r) => n(r.turns),
                    },
                    {
                        id: 'tools',
                        header: t('assistant.admin.cols.toolCalls'),
                        sortValue: (r) => r.tool_calls,
                        cell: (r) => n(r.tool_calls),
                    },
                    {
                        id: 'tokens',
                        header: t('assistant.admin.cols.tokens'),
                        sortValue: (r) => r.input_tokens + r.output_tokens,
                        cell: (r) => (
                            <span className="tabular-nums">
                                {n(r.input_tokens)} / {n(r.output_tokens)}
                            </span>
                        ),
                    },
                    {
                        id: 'credits',
                        header: t('assistant.admin.cols.credits'),
                        sortValue: (r) => r.credits,
                        cell: (r) => (
                            <span className="tabular-nums">
                                {formatCredits(r.credits, locale)}
                            </span>
                        ),
                    },
                    {
                        id: 'cost',
                        header: t('assistant.admin.cols.cost'),
                        sortValue: (r) => Number(r.cost),
                        cell: (r) => (
                            <span className="tabular-nums">
                                {amount(r.cost, 'USD')}
                            </span>
                        ),
                    },
                    {
                        id: 'errors',
                        header: t('assistant.admin.cols.errors'),
                        sortValue: (r) => r.errors,
                        cell: (r) => n(r.errors),
                    },
                    {
                        id: 'last',
                        header: t('assistant.admin.cols.lastUsed'),
                        sortValue: (r) => r.last_used_at,
                        cell: (r) => fmt(r.last_used_at),
                    },
                ]}
            />
        </div>
    );
}
