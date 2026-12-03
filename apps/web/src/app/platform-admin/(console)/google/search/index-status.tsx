'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    CircleAlert,
    CircleCheck,
    CircleDashed,
    CircleMinus,
    ExternalLink,
    RefreshCw,
    type LucideIcon,
} from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '@/i18n/client';
import { reasonKey, shortUrl } from '@/lib/google';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { inspectUrlAction, refreshIndexAction } from '../../../google-actions';
import { useNum } from '../google-ui';

type Page = Schemas['PlatformGoogleIndexPage'];
type Status = Page['status'];

const STATUS: Record<Status, { icon: LucideIcon; tone: string }> = {
    indexed: { icon: CircleCheck, tone: 'text-success' },
    not_indexed: {
        icon: CircleMinus,
        tone: 'text-amber-600 dark:text-amber-400',
    },
    problem: { icon: CircleAlert, tone: 'text-destructive' },
    waiting: { icon: CircleDashed, tone: 'text-muted-foreground' },
};
const ORDER: Status[] = ['indexed', 'not_indexed', 'problem', 'waiting'];

function StatusLabel({ status }: { status: Status }) {
    const t = useT();
    const { icon: Icon, tone } = STATUS[status];
    return (
        <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
            <Icon aria-hidden className={cn('size-4', tone)} />
            {t(`google.search.index.${status}`)}
        </span>
    );
}

/** What Google last said about each page of the sitemap. */
export function IndexStatus({
    data,
}: {
    data: Schemas['PlatformGoogleIndex'];
}) {
    const num = useNum();
    const t = useT();
    const router = useRouter();
    const format = useFormatDateTime();
    const formatDate = useFormatDate();
    const [only, setOnly] = useState<Status | null>(null);
    const [pending, start] = useTransition();
    const [checking, setChecking] = useState('');
    const busy = data.state !== 'idle';

    // The worker writes while this page is open.
    useEffect(() => {
        if (!busy) return;
        const id = setInterval(() => {
            if (!document.hidden) router.refresh();
        }, 8_000);
        return () => clearInterval(id);
    }, [busy, router]);

    const inspect = (url: string) => {
        setChecking(url);
        start(async () => {
            notify(await inspectUrlAction(url));
            setChecking('');
        });
    };
    const reason = (p: Page) => {
        const k = reasonKey(p.coverage);
        return k ? t(`google.search.reasons.${k}`) : (p.coverage ?? '');
    };
    const rows = only
        ? data.pages.filter((p) => p.status === only)
        : data.pages;

    return (
        <Card data-testid="google-index">
            <CardHeader className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid min-w-0 flex-1 basis-72 gap-1">
                    <CardTitle className="text-sm">
                        {t('google.search.index.title')}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                        {t('google.search.index.description', {
                            limit: num(data.quota_limit),
                        })}
                    </p>
                </div>
                <Button
                    variant="outline"
                    disabled={pending || busy}
                    onClick={() =>
                        start(async () => {
                            notify(await refreshIndexAction());
                        })
                    }
                    data-testid="index-refresh"
                >
                    <RefreshCw
                        aria-hidden
                        className={cn(busy && 'animate-spin')}
                    />
                    {t('google.search.index.refresh')}
                </Button>
            </CardHeader>
            <CardContent className="grid gap-4">
                <p
                    className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
                    aria-live="polite"
                    suppressHydrationWarning
                    data-testid="index-state"
                >
                    <span>
                        {data.state === 'running'
                            ? t('google.search.index.running')
                            : data.state === 'queued'
                              ? t('google.search.index.queued')
                              : t('google.search.index.finished', {
                                    date: format(data.finished_at),
                                })}
                    </span>
                    <span>
                        {t('google.search.index.quota', {
                            used: num(data.quota_used),
                            limit: num(data.quota_limit),
                        })}
                    </span>
                </p>
                {data.error && (
                    <p
                        role="alert"
                        className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm break-words"
                    >
                        <span className="font-medium">
                            {t('google.search.index.failed')}:
                        </span>{' '}
                        {data.error}
                    </p>
                )}
                {data.pages.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                        {t('google.search.index.none')}
                    </p>
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {ORDER.map((s) => (
                                <button
                                    key={s}
                                    type="button"
                                    aria-pressed={only === s}
                                    onClick={() =>
                                        setOnly(only === s ? null : s)
                                    }
                                    className={cn(
                                        'grid gap-1 rounded-xl border p-3 text-left transition-colors outline-none hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50',
                                        only === s &&
                                            'border-primary bg-accent/60',
                                    )}
                                    data-testid={`index-count-${s}`}
                                >
                                    <StatusLabel status={s} />
                                    <span className="text-xl font-semibold tabular-nums">
                                        {num(data.counts[s])}
                                    </span>
                                </button>
                            ))}
                        </div>
                        <ClientDataTable<Page>
                            rows={rows}
                            rowId={(p) => p.url}
                            storageKey="platform-google-index"
                            pageSize={50}
                            rowTestId="index-row"
                            searchText={(p) => `${p.url} ${reason(p)}`}
                            searchPlaceholder={t('google.common.filter')}
                            noMatch={
                                <p className="p-8 text-center text-sm text-muted-foreground">
                                    {t('google.common.noMatch')}
                                </p>
                            }
                            empty={
                                <p className="p-8 text-center text-sm text-muted-foreground">
                                    {t('google.common.noMatch')}
                                </p>
                            }
                            rowActions={(p) => (
                                <span className="flex justify-end gap-1">
                                    <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        disabled={pending}
                                        onClick={() => inspect(p.url)}
                                        aria-label={t(
                                            'google.search.index.inspect',
                                        )}
                                        title={t('google.search.index.inspect')}
                                    >
                                        <RefreshCw
                                            className={cn(
                                                checking === p.url &&
                                                    'animate-spin',
                                            )}
                                        />
                                    </Button>
                                    {p.link && (
                                        <Button
                                            asChild
                                            variant="ghost"
                                            size="icon-sm"
                                        >
                                            <a
                                                href={p.link}
                                                target="_blank"
                                                rel="noreferrer"
                                                aria-label={t(
                                                    'google.search.index.open',
                                                )}
                                                title={t(
                                                    'google.search.index.open',
                                                )}
                                            >
                                                <ExternalLink />
                                            </a>
                                        </Button>
                                    )}
                                </span>
                            )}
                            columns={[
                                {
                                    id: 'page',
                                    header: t('google.search.index.page'),
                                    hideable: false,
                                    sortValue: (p) => p.url,
                                    cell: (p) => (
                                        <a
                                            href={p.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            title={p.url}
                                            className="block max-w-36 truncate text-sm font-medium hover:underline sm:max-w-xs"
                                        >
                                            {shortUrl(p.url, data.site)}
                                        </a>
                                    ),
                                },
                                {
                                    id: 'status',
                                    header: t('google.search.index.status'),
                                    sortValue: (p) => ORDER.indexOf(p.status),
                                    cell: (p) => (
                                        <StatusLabel status={p.status} />
                                    ),
                                },
                                {
                                    id: 'reason',
                                    header: t('google.search.index.reason'),
                                    sortValue: reason,
                                    cell: (p) => (
                                        <span className="text-sm">
                                            {reason(p) || '—'}
                                            {p.google_canonical &&
                                                p.google_canonical !==
                                                    p.url && (
                                                    <span className="block text-xs break-all text-muted-foreground">
                                                        {t(
                                                            'google.search.index.canonical',
                                                            {
                                                                url: shortUrl(
                                                                    p.google_canonical,
                                                                    data.site,
                                                                ),
                                                            },
                                                        )}
                                                    </span>
                                                )}
                                            {p.error && (
                                                <span className="block text-xs break-words text-destructive">
                                                    {p.error}
                                                </span>
                                            )}
                                        </span>
                                    ),
                                },
                                {
                                    id: 'crawled',
                                    header: t('google.search.index.crawled'),
                                    sortValue: (p) => p.last_crawled_at ?? '',
                                    cell: (p) => (
                                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                                            {p.last_crawled_at
                                                ? formatDate(p.last_crawled_at)
                                                : t(
                                                      'google.search.index.never',
                                                  )}
                                        </span>
                                    ),
                                },
                                {
                                    id: 'checked',
                                    header: t('google.search.index.checked'),
                                    sortValue: (p) => p.inspected_at ?? '',
                                    cell: (p) => (
                                        <span
                                            className="text-sm whitespace-nowrap text-muted-foreground"
                                            suppressHydrationWarning
                                        >
                                            {p.inspected_at
                                                ? format(p.inspected_at)
                                                : t(
                                                      'google.search.index.never',
                                                  )}
                                        </span>
                                    ),
                                },
                            ]}
                        />
                    </>
                )}
            </CardContent>
        </Card>
    );
}
