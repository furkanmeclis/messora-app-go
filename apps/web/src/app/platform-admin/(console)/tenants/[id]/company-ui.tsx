'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
    AlertTriangle,
    CheckCircle2,
    ChevronRight,
    CircleAlert,
    Clock,
    Copy,
    Phone,
    ShieldCheck,
    ShieldOff,
    Webhook,
} from 'lucide-react';
import { toast } from 'sonner';
import { BillingStatusBadge, useMoney } from '@/components/billing';
import { DataRequestStatusBadge } from '@/components/data-requests';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { UsageBar, usePlanName } from '@/components/plan-usage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { PriorityBadge } from '@/app/(panel)/support/support-client';
import { useLocale, useT } from '@/i18n/client';
import { assumedLimit, deliveryError, numberLimit } from '@/i18n/meta-terms';
import { roleLabel } from '@/i18n/roles';
import type { MessageKey } from '@/i18n/translate';
import {
    COMPANY_TABS,
    type CompanySignal,
    type CompanyTab,
} from '@/lib/company';
import { formatBytes, formatCredits, usagePercent } from '@/lib/plan';
import { adminStatus, statusVariant } from '@/lib/support';
import { PRICE_CURRENCY, toMinor } from '@/lib/billing';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { EmptyState } from '../../admin-table';
import { DailyChart } from '../../daily-chart';
import { useNum } from '../../google/google-ui';
import { ToneBadge } from '../../ops-ui';
import { SlaState } from '../../tickets/inbox-client';

type Insight = Schemas['PlatformTenantInsight'];

/** The page's sections as links, so each can be opened and shared. */
export function CompanyTabs({
    id,
    current,
    marks,
}: {
    id: string;
    current: CompanyTab;
    /** The tabs something waits in, with how urgent it is. */
    marks: Partial<Record<CompanyTab, CompanySignal['level']>>;
}) {
    const t = useT();
    return (
        <nav
            aria-label={t('company.tabs.label')}
            className="mb-6 flex [scrollbar-width:none] gap-1 overflow-x-auto border-b"
            data-testid="company-tabs"
        >
            {COMPANY_TABS.map((tab) => {
                const on = tab === current;
                const mark = marks[tab];
                return (
                    <Link
                        key={tab}
                        href={`/tenants/${id}${tab === 'overview' ? '' : `?tab=${tab}`}`}
                        scroll={false}
                        aria-current={on ? 'page' : undefined}
                        // A long row scrolls on a phone: keep the open one in view.
                        ref={(el) => {
                            if (on && el?.parentElement)
                                el.parentElement.scrollLeft =
                                    el.offsetLeft -
                                    el.parentElement.offsetLeft -
                                    24;
                        }}
                        className={cn(
                            '-mb-px flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:rounded-md focus-visible:ring-3 focus-visible:ring-ring/50',
                            on && 'border-primary text-foreground',
                        )}
                        data-testid={`company-tab-${tab}`}
                    >
                        {t(`company.tabs.${tab}`)}
                        {mark && mark !== 'info' && (
                            <span
                                className={cn(
                                    'size-1.5 rounded-full',
                                    mark === 'critical'
                                        ? 'bg-destructive'
                                        : 'bg-warning',
                                )}
                                aria-hidden
                            />
                        )}
                    </Link>
                );
            })}
        </nav>
    );
}

/** Copies the company's id (logs and the API name it). */
export function CopyId({ id }: { id: string }) {
    const t = useT();
    return (
        <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('company.header.copy')}
            title={t('company.header.copy')}
            onClick={() =>
                navigator.clipboard
                    .writeText(id)
                    .then(() => toast.success(t('company.header.copied')))
            }
        >
            <Copy />
        </Button>
    );
}

const LEVEL = {
    critical: { icon: CircleAlert, cls: 'text-destructive' },
    warning: { icon: AlertTriangle, cls: 'text-warning' },
    info: { icon: Clock, cls: 'text-muted-foreground' },
} as const;

export function SignalsCard({
    id,
    signals,
}: {
    id: string;
    signals: CompanySignal[];
}) {
    const t = useT();
    const date = useFormatDate();
    return (
        <Card data-testid="company-signals">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('company.signals.title')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {signals.length === 0 ? (
                    <div className="flex items-center gap-3 text-sm">
                        <CheckCircle2
                            className="size-5 shrink-0 text-success"
                            aria-hidden
                        />
                        <div>
                            <p className="font-medium">
                                {t('company.signals.none')}
                            </p>
                            <p className="text-muted-foreground">
                                {t('company.signals.noneHint')}
                            </p>
                        </div>
                    </div>
                ) : (
                    <ul className="grid gap-x-6 sm:grid-cols-2">
                        {signals.map((s) => {
                            const { icon: Icon, cls } = LEVEL[s.level];
                            const body = (
                                <>
                                    <Icon
                                        className={cn('size-4 shrink-0', cls)}
                                        aria-hidden
                                    />
                                    <span className="min-w-0 flex-1">
                                        {t(`company.signals.kind.${s.kind}`, {
                                            count: s.count ?? 0,
                                            date: s.at
                                                ? date(s.at)
                                                : t('company.never'),
                                        })}
                                    </span>
                                </>
                            );
                            const row =
                                '-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm';
                            return (
                                <li
                                    key={s.kind}
                                    data-testid={`signal-${s.kind}`}
                                >
                                    {s.tab === 'overview' ? (
                                        <div className={row}>{body}</div>
                                    ) : (
                                        <Link
                                            href={`/tenants/${id}?tab=${s.tab}`}
                                            scroll={false}
                                            className={cn(
                                                row,
                                                'transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50',
                                            )}
                                        >
                                            {body}
                                            <ChevronRight
                                                className="size-4 shrink-0 text-muted-foreground/60"
                                                aria-hidden
                                            />
                                        </Link>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}

function Figure({
    label,
    value,
    hint,
}: {
    label: string;
    value: React.ReactNode;
    hint?: string;
}) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{value}</dd>
            {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
        </div>
    );
}

export function ActivityCard({ insight: i }: { insight: Insight }) {
    const t = useT();
    const num = useNum();
    const date = useFormatDate();
    const before = (v: number) =>
        t('google.common.before', { value: num(v), count: i.days });
    return (
        <Card data-testid="company-activity">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('company.activity.title', { count: i.days })}
                </CardTitle>
                <CardDescription>
                    {t('company.activity.privacy')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
                <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
                    <Figure
                        label={t('company.activity.total')}
                        value={num(i.messages.value)}
                        hint={before(i.messages.previous)}
                    />
                    <Figure
                        label={t('company.activity.failed')}
                        value={num(i.failed_messages.value)}
                        hint={before(i.failed_messages.previous)}
                    />
                    <Figure
                        label={t('company.activity.open')}
                        value={num(i.counts.open_conversations)}
                    />
                    <Figure
                        label={t('company.activity.last')}
                        value={
                            i.last_message_on
                                ? date(`${i.last_message_on}T12:00:00Z`)
                                : '—'
                        }
                    />
                </dl>
                <DailyChart
                    testId="company-chart"
                    series={[
                        {
                            id: 'outbound',
                            label: t('adminHome.business.outbound'),
                        },
                        {
                            id: 'inbound',
                            label: t('adminHome.business.inbound'),
                        },
                    ]}
                    extra={{
                        id: 'failed',
                        label: t('adminHome.business.failed'),
                    }}
                    points={i.series}
                    format={num}
                    empty={t('company.activity.empty')}
                />
            </CardContent>
        </Card>
    );
}

export function FailuresCard({ insight: i }: { insight: Insight }) {
    const t = useT();
    const num = useNum();
    const max = Math.max(1, ...i.failures.map((f) => f.messages));
    return (
        <Card data-testid="company-failures">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('company.failures.title')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {i.failures.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('company.failures.empty')}
                    </p>
                ) : (
                    <ul className="grid gap-3 text-sm">
                        {i.failures.map((f) => (
                            <li key={f.code} className="grid gap-1">
                                <span className="flex items-baseline justify-between gap-3">
                                    <span className="min-w-0">
                                        {deliveryError(t, f.code, f.title) ||
                                            t('company.failures.unknown')}
                                        {f.code && (
                                            <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                                                {f.code}
                                            </span>
                                        )}
                                    </span>
                                    <span className="font-medium tabular-nums">
                                        {num(f.messages)}
                                    </span>
                                </span>
                                <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                                    <span
                                        className="block h-full rounded-full bg-chart-1"
                                        style={{
                                            width: `${(f.messages / max) * 100}%`,
                                        }}
                                    />
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}

function Row({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-medium tabular-nums">
                {children}
            </dd>
        </div>
    );
}

/** The plan, its dates and money, and the limits closest to full. */
export function PlanCard({
    id,
    plan,
    billing: b,
}: {
    id: string;
    plan: Schemas['PlanOverview'];
    billing: Schemas['PlatformTenantBilling'] | null;
}) {
    const t = useT();
    const locale = useLocale();
    const date = useFormatDate();
    const money = useMoney();
    const num = useNum();
    const name = usePlanName();
    const s = b?.subscription;
    const price = s?.custom_price ?? s?.price;
    const last = b?.payments[0];
    // Documents of before the dollar prices are owed in lira.
    const due = (['USD', 'TRY'] as const)
        .map((currency) => ({
            currency,
            minor: (b?.proformas ?? [])
                .filter(
                    (p) =>
                        p.currency === currency &&
                        (p.status === 'open' || p.status === 'partially_paid'),
                )
                .reduce((sum, p) => sum + (toMinor(p.due) ?? 0), 0),
        }))
        .filter((d) => d.minor > 0);
    const usage = plan.usage
        .filter((u) => !u.unlimited && u.limit > 0)
        .sort(
            (x, y) =>
                usagePercent(y.used, y.limit) - usagePercent(x.used, x.limit),
        )
        .slice(0, 3);
    const c = plan.ai_credits;
    return (
        <Card data-testid="company-plan">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('company.plan.title')}
                </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold">{name(plan)}</span>
                    <BillingStatusBadge
                        status={s?.status ?? plan.subscription_status}
                    />
                    {s && (
                        <Badge variant="outline">
                            {t(`billing.cycle.${s.billing_cycle}`)}
                        </Badge>
                    )}
                </div>
                <dl className="divide-y border-y">
                    {plan.subscription_status === 'trial' &&
                        plan.trial_ends_at && (
                            <Row label={t('company.plan.trial')}>
                                {date(plan.trial_ends_at)}
                            </Row>
                        )}
                    {s?.period_end && (
                        <Row label={t('company.plan.period')}>
                            {date(s.period_end)}
                        </Row>
                    )}
                    {price && (
                        <Row label={t('company.plan.price')}>
                            {money(price, PRICE_CURRENCY)}
                        </Row>
                    )}
                    <Row label={t('company.plan.lastPayment')}>
                        {last
                            ? `${money(last.amount, last.currency)} · ${date(last.received_on)}`
                            : '—'}
                    </Row>
                    {due.length > 0 && (
                        <Row label={t('company.plan.due')}>
                            {due
                                .map((d) => money(d.minor, d.currency))
                                .join(' + ')}
                        </Row>
                    )}
                </dl>
                <div className="grid gap-4">
                    {usage.map((u) => (
                        <UsageBar
                            key={u.resource}
                            label={t(
                                `plans.resources.${u.resource}` as MessageKey,
                            )}
                            used={u.used}
                            limit={u.limit}
                            format={
                                u.resource === 'storage_bytes'
                                    ? (n) => formatBytes(n, locale)
                                    : num
                            }
                        />
                    ))}
                    {(c.granted > 0 || c.used > 0) && (
                        <UsageBar
                            label={t('company.plan.credits')}
                            used={c.used}
                            limit={c.unlimited ? 0 : c.granted}
                            format={(n) => formatCredits(n, locale)}
                        />
                    )}
                </div>
                <Link
                    href={`/tenants/${id}?tab=billing`}
                    scroll={false}
                    className="inline-flex w-fit items-center gap-1 text-sm text-primary hover:underline"
                >
                    {t('company.plan.more')}
                    <ChevronRight className="size-4" aria-hidden />
                </Link>
            </CardContent>
        </Card>
    );
}

/** The parts of Messora the company uses, and where it came from. */
export function ToolsCard({ insight: i }: { insight: Insight }) {
    const t = useT();
    const num = useNum();
    const when = useFormatDateTime();
    const c = i.counts;
    const used = (at?: string) =>
        at ? t('company.tools.lastUsed', { time: when(at) }) : undefined;
    const rows: { label: string; value: string; hint?: string }[] = [
        {
            label: t('company.tools.campaigns'),
            value: num(c.campaigns),
            hint:
                c.running_campaigns > 0
                    ? t('company.tools.running', {
                          count: c.running_campaigns,
                      })
                    : undefined,
        },
        { label: t('company.tools.automations'), value: num(c.automations) },
        {
            label: t('company.tools.ai'),
            value: num(c.ai_requests),
            hint:
                c.ai_failures > 0
                    ? t('company.tools.aiFailed', {
                          count: num(c.ai_failures),
                      })
                    : undefined,
        },
        {
            label: t('company.tools.apiKeys'),
            value: num(i.api_keys.active),
            hint: used(i.api_keys.last_used_at),
        },
        {
            label: t('company.tools.mcp'),
            value: num(i.mcp_connections.active),
            hint: used(i.mcp_connections.last_used_at),
        },
    ];
    if (i.own_ai_keys > 0)
        rows.push({
            label: t('company.tools.ownKeys'),
            value: num(i.own_ai_keys),
        });
    if (i.acquisition)
        rows.push({
            label: t('company.tools.source'),
            value: [i.acquisition.source, i.acquisition.medium]
                .filter(Boolean)
                .join(' / '),
            hint: i.acquisition.campaign || undefined,
        });
    return (
        <Card data-testid="company-tools">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('company.tools.title')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                <dl className="divide-y">
                    {rows.map((r) => (
                        <Row key={r.label} label={r.label}>
                            {r.value}
                            {r.hint && (
                                <span
                                    className="block text-xs font-normal text-muted-foreground"
                                    suppressHydrationWarning
                                >
                                    {r.hint}
                                </span>
                            )}
                        </Row>
                    ))}
                </dl>
            </CardContent>
        </Card>
    );
}

export function WebhooksCard({ insight: i }: { insight: Insight }) {
    const t = useT();
    const when = useFormatDateTime();
    if (i.webhooks.length === 0) return null;
    return (
        <Card data-testid="company-webhooks">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('company.webhooks.title')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                <ul className="divide-y">
                    {i.webhooks.map((w) => {
                        const state = w.disabled_reason
                            ? 'disabled'
                            : !w.active
                              ? 'off'
                              : w.failing_since
                                ? 'failing'
                                : w.last_success_at
                                  ? 'ok'
                                  : 'idle';
                        return (
                            <li
                                key={w.id}
                                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm"
                            >
                                <span className="flex min-w-0 items-center gap-2 font-mono text-xs">
                                    <Webhook
                                        className="size-4 shrink-0 text-muted-foreground"
                                        aria-hidden
                                    />
                                    <span className="truncate">{w.host}</span>
                                </span>
                                <ToneBadge
                                    level={
                                        {
                                            disabled: 'fail',
                                            off: 'none',
                                            failing: 'warn',
                                            ok: 'ok',
                                            idle: 'none',
                                        }[state]
                                    }
                                >
                                    {t(`company.webhooks.${state}`, {
                                        time: w.failing_since
                                            ? when(w.failing_since)
                                            : '',
                                    })}
                                </ToneBadge>
                            </li>
                        );
                    })}
                </ul>
            </CardContent>
        </Card>
    );
}

const QUALITY: Record<string, 'ok' | 'warn' | 'fail'> = {
    GREEN: 'ok',
    YELLOW: 'warn',
    RED: 'fail',
};

/** The company's WhatsApp accounts with their numbers. */
export function AccountsSection({ insight: i }: { insight: Insight }) {
    const t = useT();
    const when = useFormatDateTime();
    if (i.accounts.length === 0) {
        return (
            <Card>
                <EmptyState
                    icon={<Phone />}
                    title={t('company.whatsapp.empty')}
                    hint={t('company.whatsapp.emptyHint')}
                />
            </Card>
        );
    }
    return (
        <>
            {i.accounts.map((a) => (
                <Card key={a.id} data-testid="company-account">
                    <CardHeader>
                        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                            {a.name}
                            <ToneBadge
                                level={
                                    a.status === 'active'
                                        ? 'ok'
                                        : a.status === 'error'
                                          ? 'fail'
                                          : 'none'
                                }
                            >
                                {t(`company.whatsapp.status.${a.status}`)}
                            </ToneBadge>
                            <Badge variant="outline">
                                {t(
                                    `company.whatsapp.method.${a.connection_method}`,
                                )}
                            </Badge>
                        </CardTitle>
                        <CardDescription
                            className="flex flex-wrap gap-x-4 gap-y-1"
                            suppressHydrationWarning
                        >
                            <span>
                                WABA{' '}
                                <span className="font-mono">{a.waba_id}</span>
                            </span>
                            {a.last_synced_at && (
                                <span>
                                    {t('company.whatsapp.synced', {
                                        time: when(a.last_synced_at),
                                    })}
                                </span>
                            )}
                            {a.token_expires_at && (
                                <span>
                                    {t('company.whatsapp.tokenExpires', {
                                        time: when(a.token_expires_at),
                                    })}
                                </span>
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        {(a.last_error || a.token_warning) && (
                            <div
                                className={cn(
                                    'grid gap-1 rounded-lg p-3 text-sm ring-1',
                                    a.last_error
                                        ? 'bg-destructive/5 ring-destructive/25'
                                        : 'bg-warning/5 ring-warning/30',
                                )}
                            >
                                {a.token_warning && (
                                    <p className="flex gap-2 font-medium">
                                        <AlertTriangle
                                            className="mt-0.5 size-4 shrink-0 text-warning"
                                            aria-hidden
                                        />
                                        {t('company.whatsapp.tokenWarning')}
                                    </p>
                                )}
                                {a.last_error && (
                                    <p className="flex gap-2">
                                        <CircleAlert
                                            className="mt-0.5 size-4 shrink-0 text-destructive"
                                            aria-hidden
                                        />
                                        <span className="min-w-0 break-words">
                                            {a.last_error}
                                        </span>
                                    </p>
                                )}
                            </div>
                        )}
                        {a.numbers.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                {t('company.whatsapp.noNumbers')}
                            </p>
                        ) : (
                            <ul className="divide-y">
                                {a.numbers.map((n) => {
                                    const q = n.quality.toUpperCase();
                                    return (
                                        <li
                                            key={n.id}
                                            className="grid gap-3 py-3 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_repeat(3,9rem)] md:items-center"
                                            data-testid="company-number"
                                        >
                                            <div className="min-w-0">
                                                <p className="flex flex-wrap items-center gap-2 font-medium">
                                                    {n.verified_name ||
                                                        n.number}
                                                    {n.default && (
                                                        <Badge variant="secondary">
                                                            {t(
                                                                'company.whatsapp.default',
                                                            )}
                                                        </Badge>
                                                    )}
                                                    {n.notification_only && (
                                                        <Badge variant="outline">
                                                            {t(
                                                                'company.whatsapp.notificationOnly',
                                                            )}
                                                        </Badge>
                                                    )}
                                                </p>
                                                <p className="text-sm text-muted-foreground tabular-nums">
                                                    {n.number}
                                                </p>
                                            </div>
                                            <Cell
                                                label={t(
                                                    'company.whatsapp.quality',
                                                )}
                                            >
                                                <ToneBadge
                                                    level={QUALITY[q] ?? 'none'}
                                                >
                                                    {t(
                                                        `company.whatsapp.qualities.${q in QUALITY ? q : 'UNKNOWN'}` as MessageKey,
                                                    )}
                                                </ToneBadge>
                                            </Cell>
                                            <Cell
                                                label={t(
                                                    'company.whatsapp.limit',
                                                )}
                                            >
                                                {numberLimit(t, n) || '—'}
                                                {n.campaign_limit?.assumed && (
                                                    <p className="text-xs text-muted-foreground">
                                                        {assumedLimit(
                                                            t,
                                                            n.campaign_limit,
                                                        )}
                                                    </p>
                                                )}
                                            </Cell>
                                            <Cell
                                                label={t(
                                                    'company.whatsapp.state',
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        'font-mono text-xs',
                                                        n.meta_status &&
                                                            n.meta_status !==
                                                                'CONNECTED' &&
                                                            'font-semibold text-destructive',
                                                    )}
                                                >
                                                    {n.meta_status || '—'}
                                                </span>
                                            </Cell>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            ))}
        </>
    );
}

function Cell({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex items-center justify-between gap-3 text-sm md:block">
            <p className="text-xs text-muted-foreground">{label}</p>
            <div className="md:mt-0.5">{children}</div>
        </div>
    );
}

/** The company's members, with how to invite an owner. */
export function PeopleCard({
    people,
    action,
}: {
    people: Insight['people'];
    action: React.ReactNode;
}) {
    const t = useT();
    const when = useFormatDateTime();
    // The first screen is enough for nearly every company.
    const [all, setAll] = useState(false);
    const shown = all ? people : people.slice(0, 25);
    return (
        <Card data-testid="company-people">
            <CardHeader className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid gap-1">
                    <CardTitle className="text-base">
                        {t('company.people.title')}
                    </CardTitle>
                    <CardDescription>
                        {t('company.people.description')}
                    </CardDescription>
                </div>
                {action}
            </CardHeader>
            <CardContent>
                {people.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('company.people.empty')}
                    </p>
                ) : (
                    <ul className="divide-y">
                        {shown.map((p) => (
                            <li
                                key={p.id}
                                className="grid gap-2 py-3 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_8rem_10rem_10rem] md:items-center"
                                data-testid="company-person"
                            >
                                <div className="min-w-0">
                                    <p className="flex flex-wrap items-center gap-2">
                                        <Link
                                            href={`/users/${p.id}`}
                                            className="truncate font-medium hover:underline"
                                        >
                                            {p.name}
                                        </Link>
                                        <Badge variant="outline">
                                            {roleLabel(t, {
                                                key: p.role_key,
                                                name: p.role_name,
                                            })}
                                        </Badge>
                                        {p.status === 'disabled' && (
                                            <Badge variant="secondary">
                                                {t('company.people.disabled')}
                                            </Badge>
                                        )}
                                    </p>
                                    <p className="truncate text-sm text-muted-foreground">
                                        {p.email}
                                    </p>
                                </div>
                                <Cell label={t('company.people.twoFactor')}>
                                    <span className="flex items-center gap-1.5">
                                        {p.two_factor ? (
                                            <ShieldCheck
                                                className="size-4 text-success"
                                                aria-hidden
                                            />
                                        ) : (
                                            <ShieldOff
                                                className="size-4 text-muted-foreground"
                                                aria-hidden
                                            />
                                        )}
                                        {p.two_factor
                                            ? t('company.people.on')
                                            : t('company.people.off')}
                                    </span>
                                </Cell>
                                <Cell label={t('company.people.lastSeen')}>
                                    <span suppressHydrationWarning>
                                        {p.last_seen_at
                                            ? when(p.last_seen_at)
                                            : '—'}
                                    </span>
                                </Cell>
                                <Cell label={t('company.people.lastLogin')}>
                                    <span suppressHydrationWarning>
                                        {p.last_login_at
                                            ? when(p.last_login_at)
                                            : '—'}
                                    </span>
                                </Cell>
                            </li>
                        ))}
                    </ul>
                )}
                {people.length > shown.length && (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="mt-3"
                        onClick={() => setAll(true)}
                    >
                        {t('google.common.all', { count: people.length })}
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}

/** Tickets, support sessions and data requests of the company. */
export function SupportSections({
    id,
    tickets,
    sessions,
    requests,
}: {
    id: string;
    tickets: Schemas['PlatformSupportTicket'][] | null;
    sessions: Schemas['SupportGrant'][] | null;
    requests: Schemas['DataRequest'][] | null;
}) {
    const t = useT();
    const when = useFormatDateTime();
    const section = (
        title: string,
        rows: unknown[] | null,
        empty: string,
        list: React.ReactNode,
        action?: React.ReactNode,
        testId?: string,
    ) => (
        <Card data-testid={testId}>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">{title}</CardTitle>
                {action}
            </CardHeader>
            <CardContent>
                {rows === null || rows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {rows === null ? t('company.unavailable') : empty}
                    </p>
                ) : (
                    <ul className="divide-y text-sm">{list}</ul>
                )}
            </CardContent>
        </Card>
    );
    return (
        <div className="grid gap-6">
            {section(
                t('company.support.tickets'),
                tickets,
                t('company.support.noTickets'),
                tickets?.map((x) => (
                    <li
                        key={x.id}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-2.5"
                    >
                        <span className="min-w-0 flex-1 basis-64">
                            <Link
                                href={`/tickets/${x.id}`}
                                className="block truncate font-medium hover:underline"
                            >
                                {x.subject}
                            </Link>
                            <span
                                className="text-xs text-muted-foreground"
                                suppressHydrationWarning
                            >
                                {x.number} · {when(x.last_activity_at)}
                            </span>
                        </span>
                        <span className="flex flex-wrap items-center gap-2">
                            {(x.status === 'open' ||
                                x.status === 'pending') && (
                                <SlaState
                                    s={
                                        x.first_responded_at
                                            ? x.sla.resolution
                                            : x.sla.first_response
                                    }
                                />
                            )}
                            <PriorityBadge priority={x.priority} />
                            <Badge variant={statusVariant(x.status)}>
                                {adminStatus(t, x.status)}
                            </Badge>
                        </span>
                    </li>
                )),
                <Link
                    href={`/tickets?status=all&tenant_id=${id}`}
                    className="text-sm text-primary hover:underline"
                >
                    {t('company.support.allTickets')}
                </Link>,
                'company-tickets',
            )}
            <div className="grid items-start gap-6 xl:grid-cols-2">
                {section(
                    t('company.support.sessions'),
                    sessions,
                    t('company.support.noSessions'),
                    sessions?.map((g) => (
                        <li
                            key={g.id}
                            className="flex items-start justify-between gap-4 py-2.5"
                        >
                            <span className="min-w-0">
                                <span className="block break-words">
                                    {g.reason}
                                </span>
                                <span
                                    className="text-xs text-muted-foreground"
                                    suppressHydrationWarning
                                >
                                    {g.admin.email} · {when(g.created_at)} ·{' '}
                                    {g.read_only
                                        ? t('company.support.readOnly')
                                        : t('company.support.write')}
                                </span>
                            </span>
                            <ToneBadge level={g.active ? 'info' : 'none'}>
                                {g.active
                                    ? t('company.support.active')
                                    : t('company.support.ended')}
                            </ToneBadge>
                        </li>
                    )),
                )}
                {section(
                    t('company.support.dataRequests'),
                    requests,
                    t('company.support.noDataRequests'),
                    requests?.map((r) => (
                        <li
                            key={r.id}
                            className="flex items-start justify-between gap-4 py-2.5"
                        >
                            <span className="min-w-0">
                                <Link
                                    href="/data-requests"
                                    className="block hover:underline"
                                >
                                    {t(`privacy.kinds.${r.kind}` as MessageKey)}
                                </Link>
                                <span
                                    className="text-xs text-muted-foreground"
                                    suppressHydrationWarning
                                >
                                    {when(r.created_at)}
                                </span>
                            </span>
                            <DataRequestStatusBadge status={r.status} />
                        </li>
                    )),
                )}
            </div>
        </div>
    );
}
