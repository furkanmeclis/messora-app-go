'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '@/i18n/client';
import type { GoogleResult } from '@/lib/server/google';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useNum } from '../google-ui';

type Realtime = Schemas['PlatformGoogleRealtime'];

const EVERY = 30_000;

/** Who is on the website now; asks again while the page is in view. */
export function Live({ initial }: { initial: GoogleResult<Realtime> }) {
    const num = useNum();
    const t = useT();
    const [data, setData] = useState(initial.ok ? initial.data : null);
    const [failed, setFailed] = useState(!initial.ok);
    // Why, when Google or the connection said so.
    const [reason, setReason] = useState(initial.ok ? '' : initial.message);

    useEffect(() => {
        const read = async () => {
            if (document.hidden) return;
            try {
                const r = await fetch('/bff/google/realtime');
                const v = (await r.json()) as GoogleResult<Realtime>;
                setFailed(!v.ok);
                setReason(v.ok ? '' : (v.message ?? ''));
                if (v.ok) setData(v.data);
            } catch {
                setFailed(true);
            }
        };
        const id = setInterval(read, EVERY);
        document.addEventListener('visibilitychange', read);
        return () => {
            clearInterval(id);
            document.removeEventListener('visibilitychange', read);
        };
    }, []);

    const max = Math.max(1, ...(data?.minutes ?? []));
    return (
        <Card data-testid="google-live">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                    <span
                        aria-hidden
                        className={cn(
                            'size-2 rounded-full',
                            failed
                                ? 'bg-muted-foreground/40'
                                : 'bg-success motion-safe:animate-pulse',
                        )}
                    />
                    {t('google.analytics.live.title')}
                </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
                <div className="grid content-start gap-3">
                    <p>
                        <span
                            className="block text-4xl font-semibold tabular-nums"
                            data-testid="value"
                        >
                            {data ? num(data.visitors) : '—'}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {t('google.analytics.live.visitors')}
                        </span>
                    </p>
                    {data && (
                        <div
                            role="img"
                            aria-label={t('google.analytics.live.minutes')}
                            className="flex h-12 items-end gap-0.5 border-b"
                        >
                            {data.minutes.map((v, i) => {
                                const ago = data.minutes.length - 1 - i;
                                return (
                                    <span
                                        key={i}
                                        title={`${
                                            ago === 0
                                                ? t('google.analytics.live.now')
                                                : t(
                                                      'google.analytics.live.ago',
                                                      { count: ago },
                                                  )
                                        }: ${v}`}
                                        className="flex h-full flex-1 items-end"
                                    >
                                        <span
                                            className="w-full rounded-t-sm bg-chart-1"
                                            style={{
                                                height: `${(v / max) * 100}%`,
                                            }}
                                        />
                                    </span>
                                );
                            })}
                        </div>
                    )}
                </div>
                {failed && !data ? (
                    <p
                        className="text-sm text-muted-foreground"
                        data-testid="google-live-failed"
                    >
                        {t('google.analytics.live.failed')} {reason}
                    </p>
                ) : data && data.visitors === 0 && !data.events.length ? (
                    <p className="text-sm text-muted-foreground">
                        {t('google.analytics.live.nobody')}
                    </p>
                ) : (
                    data && (
                        <div className="grid min-w-0 gap-5 sm:grid-cols-3">
                            <Items
                                title={t('google.analytics.live.pages')}
                                items={data.pages}
                            />
                            <Items
                                title={t('google.analytics.live.countries')}
                                items={data.countries}
                            />
                            <Items
                                title={t('google.analytics.live.events')}
                                items={data.events}
                            />
                        </div>
                    )
                )}
            </CardContent>
        </Card>
    );
}

function Items({ title, items }: { title: string; items: Realtime['pages'] }) {
    const num = useNum();
    return (
        <div className="min-w-0">
            <h3 className="mb-1 text-xs font-medium text-muted-foreground">
                {title}
            </h3>
            <ul className="text-sm">
                {items.slice(0, 5).map((i) => (
                    <li
                        key={i.name}
                        className="flex justify-between gap-3 border-t py-1"
                    >
                        <span className="truncate" title={i.name}>
                            {i.name || '—'}
                        </span>
                        <span className="tabular-nums">{num(i.value)}</span>
                    </li>
                ))}
                {items.length === 0 && (
                    <li className="text-muted-foreground">—</li>
                )}
            </ul>
        </div>
    );
}
