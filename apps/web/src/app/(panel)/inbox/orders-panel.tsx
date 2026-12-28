'use client';

import Link from 'next/link';
import { ChevronDown, ExternalLink, ShoppingBag, Truck } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useLocale, useT } from '@/i18n/client';
import { orderTone, storeMoney, webLink } from '@/lib/stores';
import type { Schemas } from '@/lib/types';

type Order = Schemas['StoreOrder'];

/** The customer's orders in the connected stores, beside the conversation. */
export function OrdersPanel({ orders }: { orders: Order[] }) {
    const t = useT();
    if (orders.length === 0)
        return (
            <Empty className="p-4" data-testid="orders-panel">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <ShoppingBag />
                    </EmptyMedia>
                    <EmptyTitle>{t('stores.order.none')}</EmptyTitle>
                    <EmptyDescription>
                        {t('stores.order.noneHint')}
                    </EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    return (
        <ul className="space-y-3" data-testid="orders-panel">
            {orders.map((o, i) => (
                <OrderCard key={o.id} order={o} open={i === 0} />
            ))}
        </ul>
    );
}

function OrderCard({ order: o, open }: { order: Order; open: boolean }) {
    const t = useT();
    const locale = useLocale();
    const formatDate = useFormatDateTime();
    const money = (v: string) => storeMoney(v, o.currency, locale);
    const nonZero = (v: string) => v !== '' && Number(v) !== 0;
    const payment = [
        o.payment_method === 'unknown' || o.payment_method === 'other'
            ? o.payment_label
            : t(`stores.paymentMethod.${o.payment_method}`),
        o.payment_status === 'unknown'
            ? ''
            : t(`stores.paymentStatus.${o.payment_status}`),
    ].filter(Boolean);
    return (
        <li>
            <details
                open={open}
                className="group rounded-xl border bg-card"
                data-testid="order-card"
            >
                <summary className="flex cursor-pointer list-none items-start gap-2 rounded-xl p-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex items-baseline justify-between gap-2">
                            <span className="min-w-0 font-medium break-words">
                                {o.number
                                    ? t('stores.order.details', {
                                          number: o.number,
                                      })
                                    : t('stores.order.unnumbered')}
                            </span>
                            <span className="shrink-0 tabular-nums">
                                {money(o.total)}
                            </span>
                        </span>
                        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                            <Badge variant={orderTone(o.status)}>
                                {t(`stores.status.${o.status}`)}
                            </Badge>
                            <span className="text-xs text-muted-foreground tabular-nums">
                                {formatDate(o.placed_at)}
                            </span>
                        </span>
                    </span>
                    <ChevronDown
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
                    />
                </summary>
                <div className="space-y-3 border-t p-3 text-sm">
                    {o.shipments.map((s, i) => (
                        <Shipment key={i} shipment={s} />
                    ))}
                    {o.lines.length > 0 && (
                        <ul className="space-y-1.5">
                            {o.lines.map((l, i) => (
                                <li key={i} className="flex gap-2">
                                    <span className="shrink-0 text-muted-foreground tabular-nums">
                                        {l.quantity}×
                                    </span>
                                    <span className="min-w-0 flex-1 break-words">
                                        {l.name}
                                        {l.options && (
                                            <span className="block text-xs text-muted-foreground">
                                                {l.options}
                                            </span>
                                        )}
                                    </span>
                                    <span className="shrink-0 tabular-nums">
                                        {money(l.total)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                        {nonZero(o.shipping_total) && (
                            <Pair
                                label={t('stores.order.shipping')}
                                value={money(o.shipping_total)}
                            />
                        )}
                        {nonZero(o.discount_total) && (
                            <Pair
                                label={t('stores.order.discount')}
                                value={money(o.discount_total)}
                            />
                        )}
                        {payment.length > 0 && (
                            <Pair
                                label={t('stores.order.payment')}
                                value={payment.join(' · ')}
                            />
                        )}
                    </dl>
                    <p className="text-xs text-muted-foreground">
                        {o.status === 'other' && o.original_status && (
                            <span className="block">
                                {t('stores.order.original', {
                                    status: o.original_status,
                                })}
                            </span>
                        )}
                        <Link
                            href={`/stores/${o.store_id}`}
                            prefetch={false}
                            className="underline underline-offset-2 hover:text-foreground"
                        >
                            {o.store_name}
                        </Link>{' '}
                        ·{' '}
                        {t('stores.order.asOf', {
                            time: formatDate(o.synced_at),
                        })}
                    </p>
                </div>
            </details>
        </li>
    );
}

function Pair({ label, value }: { label: string; value: string }) {
    return (
        <>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right break-words tabular-nums">{value}</dd>
        </>
    );
}

function Shipment({ shipment: s }: { shipment: Schemas['StoreShipment'] }) {
    const t = useT();
    const track = webLink(s.tracking_url);
    return (
        <div className="flex items-start gap-2 rounded-lg bg-muted/50 p-2">
            <Truck
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            />
            <div className="min-w-0 flex-1">
                <p>
                    {[t(`stores.shipmentStatus.${s.status}`), s.carrier]
                        .filter(Boolean)
                        .join(' · ')}
                </p>
                {s.tracking_number && (
                    <p className="text-xs break-all text-muted-foreground">
                        <span className="sr-only">
                            {t('stores.order.tracking')}{' '}
                        </span>
                        {s.tracking_number}
                    </p>
                )}
                {track && (
                    <a
                        href={track}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                        {t('stores.order.track')}
                        <ExternalLink aria-hidden className="size-3" />
                    </a>
                )}
            </div>
        </div>
    );
}
