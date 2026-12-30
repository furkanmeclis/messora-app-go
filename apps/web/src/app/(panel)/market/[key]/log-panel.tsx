'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
    ArrowDownLeft,
    ArrowUpRight,
    History,
    RefreshCw,
    RotateCcw,
} from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { syncErrorKey } from '@/lib/extension-tools';
import type { Schemas } from '@/lib/types';
import { extensionLogAction, retryLogEntryAction } from '../actions';

type Log = Schemas['ExtensionLog'];
type Entry = Schemas['ExtensionLogEntry'];
type Filter = 'all' | 'failed' | 'in' | 'out';

const query = (f: Filter) =>
    f === 'failed' ? { status: 'failed' } : f === 'all' ? {} : { direction: f };

/** What came from the third party and what was written to it, the failed
 * ones with "Try again". */
export function LogPanel({
    extensionKey,
    initial,
}: {
    extensionKey: string;
    initial: Log;
}) {
    const t = useT();
    const [log, setLog] = useState(initial);
    const [filter, setFilter] = useState<Filter>('all');
    const [pending, start] = useTransition();
    const load = (f: Filter, before?: string) =>
        start(async () => {
            const r = await extensionLogAction(extensionKey, {
                ...query(f),
                before,
            });
            if (!notify(r) || !r.ok) return;
            setLog((l) =>
                before
                    ? {
                          ...r.data,
                          entries: [...l.entries, ...r.data.entries],
                      }
                    : r.data,
            );
        });
    const retry = (e: Entry) =>
        start(async () => {
            const r = await retryLogEntryAction(extensionKey, e.id);
            if (!notify(r)) return;
            setLog((l) => ({
                ...l,
                entries: l.entries.map((x) =>
                    x.id === e.id
                        ? { ...x, status: 'pending', retryable: false }
                        : x,
                ),
            }));
        });
    return (
        <Card data-testid="extension-log">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <History className="size-4 text-primary" />
                    {t('market.manage.log.title')}
                </CardTitle>
                <CardDescription>{t('market.manage.log.hint')}</CardDescription>
                <CardAction>
                    <Button
                        size="icon"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => load(filter)}
                        aria-label={t('market.manage.reload')}
                        title={t('market.manage.reload')}
                    >
                        {pending ? <Spinner /> : <RefreshCw />}
                    </Button>
                </CardAction>
            </CardHeader>
            <CardContent className="space-y-3">
                <Segmented
                    value={filter}
                    onValueChange={(v: Filter) => {
                        setFilter(v);
                        load(v);
                    }}
                    aria-label={t('market.manage.log.filter')}
                    options={(['all', 'failed', 'in', 'out'] as const).map(
                        (f) => ({
                            value: f,
                            label: t(`market.manage.log.filters.${f}`),
                        }),
                    )}
                />
                {log.entries.length === 0 ? (
                    <p
                        className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground"
                        data-testid="log-empty"
                    >
                        {t(
                            filter === 'all'
                                ? 'market.manage.log.empty'
                                : 'market.manage.log.noMatch',
                        )}
                    </p>
                ) : (
                    <ul className="divide-y rounded-lg border">
                        {log.entries.map((e) => (
                            <LogRow
                                key={`${e.direction}-${e.id}`}
                                entry={e}
                                disabled={pending}
                                onRetry={() => retry(e)}
                            />
                        ))}
                    </ul>
                )}
                {log.next_before && (
                    <Button
                        variant="outline"
                        className="w-full"
                        disabled={pending}
                        onClick={() => load(filter, log.next_before)}
                    >
                        {pending && <Spinner />} {t('market.manage.log.more')}
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}

function LogRow({
    entry: e,
    disabled,
    onRetry,
}: {
    entry: Entry;
    disabled: boolean;
    onRetry: () => void;
}) {
    const t = useT();
    const formatDate = useFormatDateTime();
    const Icon = e.direction === 'in' ? ArrowDownLeft : ArrowUpRight;
    return (
        <li
            className="flex items-start gap-3 p-3 text-sm"
            data-testid="log-entry"
        >
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted">
                <Icon aria-hidden className="size-3.5 text-muted-foreground" />
                <span className="sr-only">
                    {t(`market.manage.log.filters.${e.direction}`)}
                </span>
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium break-words">
                        {e.kind === 'refresh'
                            ? t('market.manage.log.refresh')
                            : e.label}
                    </span>
                    {e.status !== 'done' && (
                        <Badge
                            variant={
                                e.status === 'failed'
                                    ? 'destructive'
                                    : 'secondary'
                            }
                        >
                            {t(`market.manage.log.status.${e.status}`)}
                        </Badge>
                    )}
                </div>
                <p className="text-xs text-muted-foreground">
                    {formatDate(e.created_at)}
                    {e.contact_id && e.contact_name && (
                        <>
                            {' · '}
                            <Link
                                href={`/contacts/${e.contact_id}`}
                                prefetch={false}
                                className="underline underline-offset-2 hover:text-foreground"
                            >
                                {e.contact_name}
                            </Link>
                        </>
                    )}
                    {e.direction === 'out' &&
                        e.kind !== 'refresh' &&
                        ` · ${e.user_name ?? t(`market.manage.log.source.${e.source}`)}`}
                </p>
                {e.error_code && (
                    <p className="text-xs text-destructive">
                        {t(syncErrorKey(e.error_code) as MessageKey)}
                    </p>
                )}
            </div>
            {e.retryable && (
                <Button
                    size="sm"
                    variant="outline"
                    disabled={disabled}
                    onClick={onRetry}
                    data-testid="log-retry"
                >
                    <RotateCcw /> {t('market.manage.log.retry')}
                </Button>
            )}
        </li>
    );
}
