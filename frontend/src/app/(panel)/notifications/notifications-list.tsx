'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { CheckCheck, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import {
    markRead,
    NotificationRow,
    useAgo,
} from '@/components/notification-center';
import { useRealtimeEvents } from '@/components/realtime';
import { useT } from '@/i18n/client';
import { groupByDay, type NotificationItem } from '@/lib/notifications';

type List = {
    items: NotificationItem[];
    unread_count: number;
    has_more: boolean;
};

async function fetchPage(q: string): Promise<List | null> {
    const res = await fetch(`/bff/notifications?limit=30${q}`, {
        cache: 'no-store',
    });
    const out = (await res.json().catch(() => null)) as {
        ok: boolean;
        data?: List;
    } | null;
    return out?.ok && out.data ? out.data : null;
}

/** The full list: filter, load more, mark read. */
export function NotificationsList({ initial }: { initial: List }) {
    const t = useT();
    const ago = useAgo();
    const [list, setList] = useState(initial);
    const [filter, setFilter] = useState<'all' | 'unread'>('all');
    const [pending, start] = useTransition();
    const reload = (f = filter) =>
        start(async () => {
            const l = await fetchPage(f === 'unread' ? '&unread=true' : '');
            if (l) setList(l);
        });
    const more = () =>
        start(async () => {
            const last = list.items[list.items.length - 1];
            if (!last) return;
            const l = await fetchPage(
                `&before=${last.id}${filter === 'unread' ? '&unread=true' : ''}`,
            );
            if (l) setList({ ...l, items: [...list.items, ...l.items] });
        });
    const open = (n: NotificationItem) => {
        if (!n.read) void markRead(n.id);
    };
    return (
        <div className="grid max-w-3xl gap-4">
            {/* Live: the list follows the user channel. */}
            <RealtimeEvents onEvent={() => reload()} />
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Segmented
                    aria-label={t('notifications.title')}
                    value={filter}
                    onValueChange={(v) => {
                        setFilter(v);
                        reload(v);
                    }}
                    options={[
                        { value: 'all', label: t('notifications.filter.all') },
                        {
                            value: 'unread',
                            label: `${t('notifications.filter.unread')} (${list.unread_count})`,
                        },
                    ]}
                />
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={pending || list.unread_count === 0}
                        onClick={() =>
                            start(async () => {
                                await markRead();
                                const l = await fetchPage(
                                    filter === 'unread' ? '&unread=true' : '',
                                );
                                if (l) setList(l);
                            })
                        }
                    >
                        <CheckCheck className="size-4" />
                        {t('notifications.markAllRead')}
                    </Button>
                    <Button variant="ghost" size="sm" asChild>
                        <Link href="/account/notifications">
                            <Settings2 className="size-4" />
                            {t('notifications.settings')}
                        </Link>
                    </Button>
                </div>
            </div>
            <div className="rounded-xl border p-1">
                {list.items.length === 0 && (
                    <p className="px-3 py-12 text-center text-sm text-muted-foreground">
                        {filter === 'unread'
                            ? t('notifications.emptyUnread')
                            : t('notifications.empty')}
                    </p>
                )}
                {groupByDay(list.items, new Date()).map((g) => (
                    <section key={g.group}>
                        <h3 className="px-2.5 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                            {t(`notifications.groups.${g.group}`)}
                        </h3>
                        <ul>
                            {g.items.map((n) => (
                                <NotificationRow
                                    key={n.id}
                                    n={n}
                                    onOpen={open}
                                    ago={ago}
                                />
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
            {list.has_more && (
                <Button
                    variant="outline"
                    onClick={more}
                    disabled={pending}
                    className="justify-self-center"
                >
                    {t('notifications.loadMore')}
                </Button>
            )}
        </div>
    );
}

/** Calls onEvent for notification events of the user channel. */
function RealtimeEvents({ onEvent }: { onEvent: () => void }) {
    useRealtimeEvents((c, e) => {
        if (c.startsWith('user:') && e.type.startsWith('notification.')) {
            onEvent();
        }
    });
    return null;
}
