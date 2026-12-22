'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import {
    Building2,
    CreditCard,
    Gem,
    Handshake,
    Inbox,
    LifeBuoy,
    Phone,
    ShieldCheck,
    Wallet,
} from 'lucide-react';
import { AttentionList } from '@/components/attention-list';
import { useMoney } from '@/components/billing';
import { useFormatDateTime } from '@/components/display-preferences';
import { TrendFigure } from '@/components/trend-figure';
import { useNumbers, useT } from '@/i18n/client';
import { adminFigures, adminRows } from '@/lib/admin-home';
import { figureView } from '@/lib/home';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { MESSAGE_TRAFFIC_ID } from './billing/message-traffic';

type Overview = Schemas['PlatformOverview'];
type Event = Schemas['PlatformRecentEvent'];

/** What waits for the team, ranked by the API; each row opens its list. */
export function AdminAttention({ overview }: { overview: Overview }) {
    const t = useT();
    const money = useMoney();
    const when = useFormatDateTime();
    return (
        <AttentionList
            rows={adminRows(overview, t, { money, time: when })}
            title={t('adminHome.attention.title')}
            emptyTitle={t('adminHome.attention.empty')}
            emptyBody={t('adminHome.attention.emptyHint')}
        />
    );
}

/** The period's four figures against the one before; zeros left out. */
export function AdminFigures({ overview: o }: { overview: Overview }) {
    const t = useT();
    const numbers = useNumbers();
    const money = useMoney();
    const figures = adminFigures(o);
    if (figures.length === 0) return null;
    return (
        <section aria-labelledby="admin-figures" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 id="admin-figures" className="font-medium">
                    {t('adminHome.figures.title', { count: o.days })}
                </h2>
                <span className="text-xs text-muted-foreground">
                    {t('adminHome.figures.compare', { count: o.days })}
                </span>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {figures.map((f) => {
                    const view = figureView(f, t, numbers, String);
                    const tile = (
                        <TrendFigure
                            key={f.key}
                            id={f.key}
                            label={t(`adminHome.figures.${f.key}`)}
                            {...view}
                            value={
                                f.money
                                    ? money(f.money.amount, f.money.currency)
                                    : view.value
                            }
                            note={
                                f.other
                                    ? `+ ${money(f.other.amount, f.other.currency)}`
                                    : undefined
                            }
                        />
                    );
                    // The messages open their daily traffic on /billing.
                    return f.key === 'messages' ? (
                        <Link
                            key={f.key}
                            href={`/billing#${MESSAGE_TRAFFIC_ID}`}
                            className="rounded-xl outline-none hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/50"
                            data-testid="figure-messages-link"
                        >
                            {tile}
                        </Link>
                    ) : (
                        <Fragment key={f.key}>{tile}</Fragment>
                    );
                })}
            </div>
        </section>
    );
}

/** How many events the home lists. */
const RECENT = 6;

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
        <section
            aria-labelledby="admin-recent"
            className="space-y-3"
            data-testid="recent"
        >
            <h2 id="admin-recent" className="font-medium">
                {t('adminHome.recent.title')}
            </h2>
            <div className="rounded-xl bg-card px-2 py-1 ring-1 ring-foreground/10">
                {events.length === 0 ? (
                    <p className="flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground">
                        <Inbox className="size-4" aria-hidden />
                        {t('adminHome.recent.empty')}
                    </p>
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
                                        className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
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
            </div>
        </section>
    );
}
