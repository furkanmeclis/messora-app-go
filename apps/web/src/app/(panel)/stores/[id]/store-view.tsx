'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import {
    Bot,
    ExternalLink,
    Plug,
    RefreshCw,
    Store as StoreIcon,
    TriangleAlert,
} from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    isReading,
    lastRead,
    storeError,
    storeTone,
    syncTone,
    webLink,
} from '@/lib/stores';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { getStoreAction, syncStoreAction } from '../actions';

type Store = Schemas['Store'];

/** How often the page asks for a store that is being read. */
const POLL_MS = 5000;

export function StoreView({
    initial,
    canManage,
    canSeeAI,
}: {
    initial: Store;
    canManage: boolean;
    canSeeAI: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const formatDate = useFormatDateTime();
    const [store, setStore] = useState(initial);
    const [pending, start] = useTransition();
    const reading = isReading(store);

    useEffect(() => {
        if (!reading) return;
        const timer = setInterval(async () => {
            const r = await getStoreAction(store.id);
            if (r.ok) setStore(r.data);
        }, POLL_MS);
        return () => clearInterval(timer);
    }, [reading, store.id]);

    const again = () =>
        start(async () => {
            const r = await syncStoreAction(store.id);
            if (notify(r) && r.ok) setStore(r.data);
        });

    const error = storeError(store);
    const home = webLink(store.url);
    const number = new Intl.NumberFormat(locale);
    const last = lastRead(store);

    return (
        <>
            <PageHeading
                title={store.name}
                description={store.url}
                icon={<StoreIcon />}
                actions={
                    <>
                        {home && (
                            <Button asChild variant="outline">
                                <a
                                    href={home}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    <ExternalLink /> {t('stores.openStore')}
                                </a>
                            </Button>
                        )}
                        {canManage && (
                            <Button asChild variant="outline">
                                <Link href={`/market/${store.extension_key}`}>
                                    <Plug /> {t('stores.connection')}
                                </Link>
                            </Button>
                        )}
                        {canManage && (
                            <Button
                                onClick={again}
                                disabled={
                                    pending ||
                                    reading ||
                                    store.state === 'paused' ||
                                    !!store.connection_error
                                }
                                title={t('stores.againHint')}
                                data-testid="store-sync"
                            >
                                {pending ? <Spinner /> : <RefreshCw />}
                                {t('stores.again')}
                            </Button>
                        )}
                    </>
                }
            />
            <div className="space-y-6">
                <Card data-testid="store-state">
                    <CardContent className="space-y-4">
                        <div
                            className="flex flex-wrap items-center gap-x-3 gap-y-1"
                            role="status"
                        >
                            <Badge variant={storeTone[store.state]}>
                                {reading && <Spinner className="size-3" />}
                                {t(`stores.state.${store.state}`)}
                            </Badge>
                            <p className="text-sm text-muted-foreground">
                                {t(
                                    store.connection_error
                                        ? 'stores.connectionHint'
                                        : `stores.stateHint.${store.state}`,
                                )}
                            </p>
                        </div>
                        {error && (
                            <Alert variant="destructive">
                                <TriangleAlert />
                                <AlertTitle>
                                    {t(
                                        `market.connections.errors.${error.code || 'remote_error'}` as MessageKey,
                                    )}
                                </AlertTitle>
                                {error.message && (
                                    <AlertDescription className="break-words">
                                        {error.message}
                                    </AlertDescription>
                                )}
                            </Alert>
                        )}
                        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                            <Figure label={t('stores.products')}>
                                {number.format(store.product_count)}
                            </Figure>
                            <Figure label={t('stores.orders')}>
                                {number.format(store.order_count)}
                            </Figure>
                            <Figure label={t('stores.currency')}>
                                {store.currency || '–'}
                            </Figure>
                            <Figure label={t('stores.lastUpdate')} small>
                                {last ? formatDate(last) : t('stores.never')}
                            </Figure>
                        </dl>
                    </CardContent>
                </Card>
                <div className="grid gap-6 lg:grid-cols-2">
                    {store.syncs.map((y) => (
                        <SyncCard key={y.resource} sync={y} />
                    ))}
                </div>
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Bot className="size-4 text-primary" />
                            {t('stores.ai')}
                        </CardTitle>
                        <CardDescription>
                            {t(
                                store.ai_lookups
                                    ? 'stores.aiOn'
                                    : 'stores.aiOff',
                            )}
                        </CardDescription>
                    </CardHeader>
                    {store.ai_lookups && canSeeAI && (
                        <CardContent>
                            <Button asChild size="sm" variant="outline">
                                <Link href="/ai-profiles">
                                    {t('nav.aiProfiles')}
                                </Link>
                            </Button>
                        </CardContent>
                    )}
                </Card>
            </div>
        </>
    );
}

function Figure({
    label,
    small,
    children,
}: {
    label: string;
    small?: boolean;
    children: React.ReactNode;
}) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd
                className={
                    small
                        ? 'mt-1 text-sm font-medium'
                        : 'text-2xl font-semibold tabular-nums'
                }
            >
                {children}
            </dd>
        </div>
    );
}

function SyncCard({ sync: y }: { sync: Schemas['StoreSync'] }) {
    const t = useT();
    const formatDate = useFormatDateTime();
    const rows: [string, string][] = [
        [
            t('stores.lastSuccess'),
            y.last_success_at
                ? formatDate(y.last_success_at)
                : t('stores.never'),
        ],
        [
            t('stores.lastFull'),
            y.last_full_at ? formatDate(y.last_full_at) : t('stores.never'),
        ],
    ];
    if (y.state === 'ok' || y.state === 'failing')
        rows.push([
            t(y.state === 'ok' ? 'stores.next' : 'stores.retry'),
            formatDate(y.next_run_at),
        ]);
    return (
        <Card data-testid={`store-sync-${y.resource}`}>
            <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                    {t(`stores.resource.${y.resource}`)}
                    <Badge variant={syncTone[y.state]}>
                        {t(`stores.sync.${y.state}`)}
                    </Badge>
                </CardTitle>
                <CardDescription>
                    {t(
                        y.resource === 'orders'
                            ? 'stores.ordersHint'
                            : 'stores.productsHint',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                    {rows.map(([label, value]) => (
                        <div key={label} className="contents">
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd className="text-right tabular-nums">{value}</dd>
                        </div>
                    ))}
                </dl>
                {y.state === 'running' && y.items > 0 && (
                    <p className="text-muted-foreground tabular-nums">
                        {t('stores.read', { count: y.items })}
                    </p>
                )}
                {y.skipped > 0 && (
                    <p className="text-muted-foreground">
                        <span className="font-medium text-foreground">
                            {t('stores.skipped', { count: y.skipped })}
                        </span>{' '}
                        {t('stores.skippedHint')}
                    </p>
                )}
            </CardContent>
        </Card>
    );
}
