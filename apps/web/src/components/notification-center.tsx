'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
    Bell,
    BellRing,
    Bot,
    BookUser,
    CheckCheck,
    CreditCard,
    Inbox,
    LifeBuoy,
    Megaphone,
    Settings2,
    ShieldCheck,
    type LucideIcon,
} from 'lucide-react';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { RESYNCED, useRealtimeEvents } from '@/components/realtime';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    badge,
    groupByDay,
    safeLink,
    shouldToast,
    type NotificationItem,
} from '@/lib/notifications';
import { useBackCloses } from '@/hooks/use-back-closes';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = {
    inbox: Inbox,
    campaigns: Megaphone,
    contacts: BookUser,
    automations: Bot,
    billing: CreditCard,
    support: LifeBuoy,
    security: ShieldCheck,
};

type List = {
    items: NotificationItem[];
    unread_count: number;
    has_more: boolean;
};

async function fetchList(q = ''): Promise<List> {
    const res = await fetch(`/bff/notifications?limit=20${q}`, {
        cache: 'no-store',
    });
    const out = (await res.json()) as { ok: boolean; data?: List };
    if (!out.ok || !out.data) throw new Error('notifications');
    return out.data;
}

/** Marks one notification (or all with no id) read; the new unread count. */
export async function markRead(id?: string): Promise<number | null> {
    const res = await fetch('/bff/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? { id } : {}),
    });
    const out = (await res.json().catch(() => null)) as {
        ok: boolean;
        data?: { unread_count: number };
    } | null;
    return out?.ok && out.data ? out.data.unread_count : null;
}

/** A relative "time ago" in the user's language. */
export function useAgo() {
    const locale = useLocale();
    return useCallback(
        (iso: string) => {
            const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
            const rtf = new Intl.RelativeTimeFormat(locale, {
                numeric: 'auto',
                style: 'short',
            });
            if (s < 60) return rtf.format(0, 'second');
            if (s < 3600) return rtf.format(-Math.floor(s / 60), 'minute');
            if (s < 86400) return rtf.format(-Math.floor(s / 3600), 'hour');
            return rtf.format(-Math.floor(s / 86400), 'day');
        },
        [locale],
    );
}

/** One notification row (the bell's panel and the notifications page). */
export function NotificationRow({
    n,
    onOpen,
    ago,
}: {
    n: NotificationItem;
    onOpen: (n: NotificationItem) => void;
    ago: (iso: string) => string;
}) {
    const t = useT();
    const Icon = ICONS[n.category] ?? Bell;
    return (
        <li>
            <Link
                href={safeLink(n.link)}
                onClick={() => onOpen(n)}
                data-testid="notification"
                data-kind={n.kind}
                data-read={n.read}
                className={cn(
                    'flex gap-3 rounded-lg px-2.5 py-2.5 text-sm transition-colors hover:bg-accent',
                    !n.read && 'bg-primary/5',
                )}
            >
                <span
                    className={cn(
                        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
                        n.read
                            ? 'bg-muted text-muted-foreground'
                            : 'bg-primary/15 text-primary',
                    )}
                >
                    <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-2">
                        <span
                            className={cn(
                                'min-w-0 flex-1 leading-snug',
                                !n.read && 'font-medium',
                            )}
                        >
                            {n.title}
                        </span>
                        {n.count > 1 && (
                            <span className="shrink-0 rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground tabular-nums">
                                {t('notifications.times', { count: n.count })}
                            </span>
                        )}
                    </span>
                    {n.body && (
                        <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                            {n.body}
                        </span>
                    )}
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                        {t(
                            `notifications.categories.${n.category}` as MessageKey,
                        )}{' '}
                        · {ago(n.updated_at)}
                    </span>
                </span>
                {!n.read && (
                    <span
                        aria-hidden
                        className="mt-2 size-2 shrink-0 rounded-full bg-primary"
                    />
                )}
            </Link>
        </li>
    );
}

/**
 * The bell in the top bar: the person's notifications in this workspace
 * with an unread badge, grouped by day, marked read when opened or all
 * at once, and kept live by the user channel (`user:<id>`:
 * notification.created and notification.read, re-synced after a gap).
 * The second tab is the live activity feed of the connection.
 */
export function NotificationCenter({
    userId,
    activity,
}: {
    userId: string;
    activity: React.ReactNode;
}) {
    const t = useT();
    const router = useRouter();
    const ago = useAgo();
    const [open, setOpen] = useState(false);
    const isMobile = useIsMobile();
    useBackCloses(isMobile && open, () => setOpen(false));
    const [tab, setTab] = useState('notifications');
    const [list, setList] = useState<List | null>(null);
    const [failed, setFailed] = useState(false);
    const [, tick] = useState(0);
    const channel = `user:${userId}`;
    const toastFor = useRef(new Set<string>());
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    const load = useCallback(() => {
        fetchList()
            .then((l) => {
                setList(l);
                setFailed(false);
                // Live notifications announced while loading pop up once.
                for (const n of l.items) {
                    if (!toastFor.current.has(n.id)) continue;
                    toastFor.current.delete(n.id);
                    toast(n.title, {
                        id: `notification-${n.id}`,
                        description: n.body || undefined,
                        action: {
                            label: t('notifications.open'),
                            onClick: () => {
                                void markRead(n.id);
                                router.push(safeLink(n.link));
                            },
                        },
                    });
                }
            })
            .catch(() => setFailed(true));
    }, [router, t]);

    useEffect(() => {
        load();
        const i = setInterval(() => tick((n) => n + 1), 60_000);
        return () => {
            clearInterval(i);
            clearTimeout(timer.current);
        };
    }, [load]);

    useRealtimeEvents((c, e) => {
        if (c !== channel) return;
        if (typeof e.unread_count === 'number') {
            const unread = e.unread_count;
            setList((l) => (l ? { ...l, unread_count: unread } : l));
        }
        if (e.type === 'notification.created' || e.type === RESYNCED) {
            if (shouldToast(e) && typeof e.notification_id === 'string') {
                toastFor.current.add(e.notification_id);
            }
            clearTimeout(timer.current);
            timer.current = setTimeout(load, 250);
        } else if (e.type === 'notification.read') {
            const id =
                typeof e.notification_id === 'string'
                    ? e.notification_id
                    : null;
            setList((l) =>
                l
                    ? {
                          ...l,
                          items: l.items.map((n) =>
                              !id || n.id === id ? { ...n, read: true } : n,
                          ),
                      }
                    : l,
            );
        }
    });

    const unread = list?.unread_count ?? 0;
    const openOne = (n: NotificationItem) => {
        setOpen(false);
        if (n.read) return;
        setList((l) =>
            l
                ? {
                      ...l,
                      unread_count: Math.max(0, l.unread_count - 1),
                      items: l.items.map((x) =>
                          x.id === n.id ? { ...x, read: true } : x,
                      ),
                  }
                : l,
        );
        void markRead(n.id);
    };
    const readAll = () => {
        setList((l) =>
            l
                ? {
                      ...l,
                      unread_count: 0,
                      items: l.items.map((x) => ({ ...x, read: true })),
                  }
                : l,
        );
        void markRead().then((left) => {
            if (left !== null) toast.success(t('notifications.allRead'));
        });
    };

    const items = list?.items ?? [];
    const label = unread
        ? t('notifications.unread', { count: unread })
        : t('notifications.bell');
    const iconButton =
        'relative flex size-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 outline-none';

    return (
        <Popover
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (o) {
                    load();
                }
            }}
        >
            <PopoverTrigger asChild>
                <button
                    type="button"
                    aria-label={label}
                    data-testid="notification-bell"
                    className={cn(iconButton, unread > 0 && 'text-foreground')}
                >
                    {unread > 0 ? (
                        <BellRing className="size-4" />
                    ) : (
                        <Bell className="size-4" />
                    )}
                    {unread > 0 ? (
                        <span
                            data-testid="notification-badge"
                            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground"
                        >
                            {badge(unread)}
                        </span>
                    ) : null}
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                className="w-[min(24rem,calc(100vw-2rem))] p-0"
                data-testid="notification-panel"
                aria-label={t('notifications.title')}
            >
                <Tabs
                    value={tab}
                    onValueChange={(v) => {
                        setTab(v);
                    }}
                >
                    <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
                        <TabsList>
                            <TabsTrigger value="notifications">
                                {t('notifications.tabs.notifications')}
                                {unread > 0 && (
                                    <span className="ml-1 text-xs text-primary tabular-nums">
                                        {badge(unread)}
                                    </span>
                                )}
                            </TabsTrigger>
                            <TabsTrigger value="activity">
                                {t('notifications.tabs.activity')}
                            </TabsTrigger>
                        </TabsList>
                        {tab === 'notifications' && (
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={t('notifications.markAllRead')}
                                title={t('notifications.markAllRead')}
                                // Not `disabled`: it would lose the focus.
                                aria-disabled={unread === 0}
                                className="aria-disabled:cursor-default aria-disabled:opacity-50"
                                onClick={() => unread > 0 && readAll()}
                            >
                                <CheckCheck className="size-4" />
                            </Button>
                        )}
                    </div>
                    <TabsContent value="notifications" className="m-0">
                        <div className="max-h-[26rem] overflow-y-auto p-1">
                            {failed && !list && (
                                <p className="px-3 py-8 text-center text-xs text-muted-foreground">
                                    {t('notifications.loadFailed')}
                                </p>
                            )}
                            {list && items.length === 0 && (
                                <p className="px-3 py-10 text-center text-xs text-muted-foreground">
                                    {t('notifications.empty')}
                                </p>
                            )}
                            {groupByDay(items, new Date()).map((g) => (
                                <section key={g.group}>
                                    <h3 className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                                        {t(`notifications.groups.${g.group}`)}
                                    </h3>
                                    <ul>
                                        {g.items.map((n) => (
                                            <NotificationRow
                                                key={n.id}
                                                n={n}
                                                onOpen={openOne}
                                                ago={ago}
                                            />
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                        <div className="flex items-center justify-between border-t px-3 py-2 text-xs">
                            <Link
                                href="/notifications"
                                onClick={() => setOpen(false)}
                                className="font-medium text-primary hover:underline"
                            >
                                {t('notifications.seeAll')}
                            </Link>
                            <Link
                                href="/account/notifications"
                                onClick={() => setOpen(false)}
                                className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
                            >
                                <Settings2 className="size-3.5" />
                                {t('notifications.settings')}
                            </Link>
                        </div>
                    </TabsContent>
                    <TabsContent value="activity" className="m-0">
                        {activity}
                    </TabsContent>
                </Tabs>
            </PopoverContent>
        </Popover>
    );
}
