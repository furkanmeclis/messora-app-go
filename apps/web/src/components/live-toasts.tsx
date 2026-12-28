'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { MessagesSquare, X } from 'lucide-react';
import { toast } from 'sonner';
import { ContactAvatar } from '@/app/(panel)/inbox/contact-avatar';
import { NotificationIcon } from '@/components/notification-icon';
import { TOAST_TILE } from '@/components/ui/sonner';
import { useLocale, useT } from '@/i18n/client';
import {
    alreadyOpen,
    arrived,
    conversationOf,
    NOTHING,
    SLOTS,
    toneOf,
    without,
    type Shown,
    type Slot,
} from '@/lib/live-toasts';
import { safeLink, type NotificationItem } from '@/lib/notifications';
import { cn } from '@/lib/utils';

const TOAST_ID: Record<Slot, string> = {
    messages: 'live-messages',
    others: 'live-notifications',
};
const LASTS = 8_000;

/**
 * Shows notifications that arrive while the panel is open, at most one
 * toast for messages and one for the rest (lib/live-toasts.ts).
 */
export function useLiveToasts(markRead: (id: string) => void) {
    const router = useRouter();
    const shown = useRef<Shown>(NOTHING);
    const round = useRef(0);

    const draw = useCallback(
        (next: Shown) => {
            const before = shown.current;
            shown.current = next;
            for (const slot of SLOTS) {
                const items = next[slot];
                if (items === before[slot]) continue;
                const id = TOAST_ID[slot];
                if (items.length === 0) {
                    toast.dismiss(id);
                    continue;
                }
                const gone = () => {
                    shown.current = { ...shown.current, [slot]: [] };
                };
                const only = items.length === 1 ? items[0] : undefined;
                // Sonner starts the time again only when it changes.
                round.current = 1 - round.current;
                toast.custom(
                    () => (
                        <LiveToast
                            slot={slot}
                            items={items}
                            onOpen={() => {
                                gone();
                                toast.dismiss(id);
                                if (only) markRead(only.id);
                                router.push(
                                    only
                                        ? safeLink(only.link)
                                        : slot === 'messages'
                                          ? '/inbox?status=open&unread=1'
                                          : '/notifications',
                                );
                            }}
                            onClose={() => {
                                gone();
                                toast.dismiss(id);
                            }}
                        />
                    ),
                    {
                        id,
                        duration: LASTS + round.current,
                        onDismiss: gone,
                        onAutoClose: gone,
                    },
                );
            }
        },
        [router, markRead],
    );

    const show = useCallback(
        (items: NotificationItem[]) => {
            const fresh = items.filter(
                (n) => !n.read && !alreadyOpen(n.link, window.location),
            );
            if (fresh.length > 0) draw(arrived(shown.current, fresh));
        },
        [draw],
    );
    /** Read elsewhere: one notification, or all of them with null. */
    const drop = useCallback(
        (id: string | null) => draw(without(shown.current, id)),
        [draw],
    );
    return { show, drop };
}

/** The customer of a message, once known; its icon until then. */
function MessageAvatar({ link }: { link: string }) {
    const c = conversationOf(link);
    const [contact, setContact] = useState<{
        id: string;
        name: string;
    } | null>(null);
    useEffect(() => {
        if (!c) return;
        let left = false;
        fetch(`/bff/conversation-contact?c=${encodeURIComponent(c)}`)
            .then(
                (r) =>
                    r.json() as Promise<{
                        data?: { id: string; name: string };
                    }>,
            )
            .then((r) => !left && r.data && setContact(r.data))
            .catch(() => {});
        return () => {
            left = true;
        };
    }, [c]);
    if (!contact) return <Tile kind="" category="inbox" />;
    return (
        <span aria-hidden>
            <ContactAvatar id={contact.id} name={contact.name} />
        </span>
    );
}

function Tile({ kind, category }: { kind: string; category: string }) {
    return (
        <span aria-hidden className={TOAST_TILE[toneOf(kind)]}>
            <NotificationIcon category={category} className="size-4" />
        </span>
    );
}

function LiveToast({
    slot,
    items,
    onOpen,
    onClose,
}: {
    slot: Slot;
    items: NotificationItem[];
    onOpen: () => void;
    onClose: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const first = items[0]!;
    const one = items.length === 1;
    // The conversation was opened meanwhile.
    const pathname = usePathname();
    const mounted = useRef(pathname);
    useEffect(() => {
        if (mounted.current === pathname) return;
        mounted.current = pathname;
        if (one && alreadyOpen(first.link, window.location)) onClose();
    }, [pathname, one, first.link, onClose]);
    const time = new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(first.updated_at));
    return (
        <div
            data-testid="live-toast"
            data-slot-name={slot}
            className="flex w-[min(24rem,calc(100vw-2rem))] items-start gap-3 rounded-2xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
        >
            {one ? (
                slot === 'messages' ? (
                    <MessageAvatar key={first.link} link={first.link} />
                ) : (
                    <Tile kind={first.kind} category={first.category} />
                )
            ) : slot === 'messages' ? (
                <span aria-hidden className={TOAST_TILE.default}>
                    <MessagesSquare className="size-4" />
                </span>
            ) : (
                <Tile kind="" category="" />
            )}
            <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-medium">
                    {one
                        ? first.title
                        : t(`notifications.live.${slot}`, {
                              count: items.length,
                          })}
                </p>
                {one
                    ? first.body && (
                          <p className="mt-0.5 line-clamp-2 text-muted-foreground">
                              {first.body}
                          </p>
                      )
                    : items.slice(0, 2).map((n) => (
                          <p
                              key={n.id}
                              className="truncate text-muted-foreground"
                          >
                              {n.title}
                          </p>
                      ))}
                <div className="mt-1.5 flex items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={onOpen}
                        className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                        {t('notifications.open')}
                    </button>
                    <time
                        dateTime={first.updated_at}
                        className="text-xs text-muted-foreground tabular-nums"
                    >
                        {time}
                    </time>
                </div>
            </div>
            <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className={cn(
                    '-mt-1 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none',
                    'hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                )}
            >
                <X className="size-4" />
            </button>
        </div>
    );
}
