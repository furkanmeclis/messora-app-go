'use client';

import Link from 'next/link';
import {
    BellRing,
    Building2,
    CheckCircle2,
    ChevronRight,
    CreditCard,
    Gem,
    Handshake,
    History,
    LifeBuoy,
    Phone,
    ShieldCheck,
    Wallet,
} from 'lucide-react';
import { useMoney } from '@/components/billing';
import { useFormatDateTime } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import { adminRows, adminWaitingCount, type AdminRow } from '@/lib/admin-home';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CardEmpty, DashCard } from './dashboard/cards';

type Attention = Schemas['PlatformAttention'];
type Event = Schemas['PlatformRecentEvent'];

const DOT = {
    danger: 'bg-destructive',
    warning: 'bg-warning',
    info: 'bg-primary/60',
} as const;

/** How many rows the card shows before "more". */
const WAITING = 6;

/** What waits for the team, ranked by the API; each row opens its list. */
export function AdminAttention({ attention }: { attention: Attention[] }) {
    const t = useT();
    const money = useMoney();
    const when = useFormatDateTime();
    const rows = adminRows(attention, t, { money, time: when });
    const waiting = adminWaitingCount(attention);
    const list = (part: AdminRow[]) => (
        <ul className="grid">
            {part.map((r) => (
                <li
                    key={r.key}
                    className="min-w-0"
                    data-testid="attention-row"
                    data-tone={r.tone}
                    data-key={r.key}
                >
                    <Link
                        href={r.href ?? '/'}
                        title={r.action}
                        className="group -mx-2 flex items-start gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                        <span
                            aria-hidden
                            className={cn(
                                'mt-1.5 size-2 shrink-0 rounded-full',
                                DOT[r.tone],
                            )}
                        />
                        <span className="min-w-0 flex-1">
                            <span className="block font-medium break-words">
                                {r.title}
                            </span>
                            {r.detail && (
                                <span
                                    className="block text-xs text-muted-foreground"
                                    suppressHydrationWarning
                                >
                                    {r.detail}
                                </span>
                            )}
                        </span>
                        <ChevronRight
                            aria-hidden
                            className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                        />
                    </Link>
                </li>
            ))}
        </ul>
    );
    return (
        <DashCard
            icon={<BellRing />}
            title={
                waiting > 0
                    ? t('adminHome.heading.waiting', { count: waiting })
                    : t('adminHome.heading.calm')
            }
            testId="admin-attention"
        >
            {rows.length === 0 ? (
                <div
                    className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center text-sm text-muted-foreground"
                    data-testid="attention-empty"
                >
                    <CheckCircle2 aria-hidden className="size-6 text-success" />
                    {t('adminHome.attention.emptyHint')}
                </div>
            ) : (
                <div>
                    {list(rows.slice(0, WAITING))}
                    {rows.length > WAITING && (
                        <details>
                            <summary className="w-fit cursor-pointer py-1.5 text-xs text-muted-foreground hover:text-foreground">
                                {t('dashboard.more', {
                                    count: rows.length - WAITING,
                                })}
                            </summary>
                            {list(rows.slice(WAITING))}
                        </details>
                    )}
                </div>
            )}
        </DashCard>
    );
}

/** How many events the home lists. */
const RECENT = 8;

const EVENTS: Record<
    Event['kind'],
    { icon: React.ElementType; href: (e: Event) => string }
> = {
    company_created: {
        icon: Building2,
        href: (e) => `/tenants/${e.ref_id}`,
    },
    payment: {
        icon: Wallet,
        href: (e) => `/tenants/${e.tenant?.id}?tab=billing`,
    },
    card_failed: {
        icon: CreditCard,
        href: (e) => `/tenants/${e.tenant?.id}?tab=billing`,
    },
    ticket: { icon: LifeBuoy, href: (e) => `/tickets/${e.ref_id}` },
    plan_request: { icon: Gem, href: () => '/plan-requests' },
    data_request: { icon: ShieldCheck, href: () => '/data-requests' },
    provider_application: {
        icon: Handshake,
        href: (e) => `/providers?id=${e.ref_id}`,
    },
    number_connected: { icon: Phone, href: (e) => `/onboardings/${e.ref_id}` },
};

/** The latest events in one line each, with a link to its record. */
export function RecentCard({ events }: { events: Event[] }) {
    const t = useT();
    const money = useMoney();
    const when = useFormatDateTime();
    return (
        <DashCard
            icon={<History />}
            title={t('adminHome.recent.title')}
            testId="recent"
        >
            {events.length === 0 ? (
                <CardEmpty>{t('adminHome.recent.empty')}</CardEmpty>
            ) : (
                <ol className="grid">
                    {events.slice(0, RECENT).map((e) => {
                        const { icon: Icon, href } = EVENTS[e.kind];
                        // Free text only where it says more than the kind.
                        const what =
                            e.kind === 'ticket' ||
                            e.kind === 'provider_application'
                                ? e.title
                                : e.amount
                                  ? money(e.amount, e.currency ?? 'USD')
                                  : '';
                        return (
                            <li
                                key={`${e.kind}-${e.ref_id}-${e.at}`}
                                className="min-w-0"
                            >
                                <Link
                                    href={href(e)}
                                    className="-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
                                >
                                    <Icon
                                        className={cn(
                                            'size-3.5 shrink-0 text-muted-foreground',
                                            e.kind === 'card_failed' &&
                                                'text-destructive',
                                        )}
                                        aria-hidden
                                    />
                                    <span className="min-w-0 flex-1 truncate">
                                        <span className="font-medium">
                                            {t(
                                                `adminHome.recent.kind.${e.kind}`,
                                            )}
                                        </span>
                                        {(e.tenant?.name || what) && (
                                            <span className="text-muted-foreground">
                                                {' · '}
                                                {[e.tenant?.name, what]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </span>
                                        )}
                                    </span>
                                    <time
                                        dateTime={e.at}
                                        className="shrink-0 text-xs text-muted-foreground tabular-nums"
                                        suppressHydrationWarning
                                    >
                                        {when(e.at)}
                                    </time>
                                </Link>
                            </li>
                        );
                    })}
                </ol>
            )}
        </DashCard>
    );
}
