import {
    useCallback,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    RESYNCED,
    useRealtimeEvents,
    useRealtimeState,
} from '@/components/realtime';
import { badge } from '@/lib/notifications';
import { retryDelay } from '@/lib/rate-limit';
import type { Schemas } from '@/lib/types';
import { changesUnread, readIn, titleWithCount } from '@/lib/unread';

type Unread = Schemas['UnreadConversations'];

const NONE: Unread = { unread: 0, waiting_human: 0, department_ids: [] };

// The menu reads the numbers; the inbox shows one of them, too.
let waitingHuman = 0;
const listeners = new Set<() => void>();
function shareWaitingHuman(n: number) {
    if (n === waitingHuman) return;
    waitingHuman = n;
    for (const l of listeners) l();
}

/** Open conversations handed over that nobody has taken, live with the
 * menu's count. */
export const useWaitingHuman = () =>
    useSyncExternalStore(
        (l) => {
            listeners.add(l);
            return () => listeners.delete(l);
        },
        () => waitingHuman,
        () => 0,
    );

/**
 * Open conversations with unread messages the member may see, live over the
 * panel's connection: read again when one changes and after a reconnect.
 * Many changes at once (the answers to a campaign) are one read.
 */
export function useUnreadConversations(enabled: boolean): Unread {
    const [state, setState] = useState(NONE);
    const [refused, setRefused] = useState<{ wait: number } | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const last = useRef(0);

    const load = useCallback(() => {
        last.current = Date.now();
        fetch('/bff/unread-conversations', { cache: 'no-store' })
            .then(async (res) => {
                const wait = retryDelay({
                    status: res.status,
                    retryAfter: res.headers.get('Retry-After'),
                });
                if (wait) return setRefused({ wait });
                const out = (await res.json()) as { data?: Unread };
                // A failed read keeps the last number; the next change reads
                // again.
                if (!out.data) return;
                setState(out.data);
                shareWaitingHuman(out.data.waiting_human);
            })
            .catch(() => {});
    }, []);
    // The request limit is used up: no read before it says so.
    useEffect(() => {
        if (!refused) return;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            timer.current = undefined;
            load();
        }, refused.wait);
    }, [refused, load]);
    useEffect(() => () => clearTimeout(timer.current), []);

    // On the first connection and after each interruption.
    const connection = useRealtimeState();
    const connected = connection === 'connected';
    useEffect(() => {
        if (enabled) load();
    }, [enabled, connected, load]);

    useRealtimeEvents((_, e) => {
        if (!enabled || timer.current || !changesUnread(e.type, RESYNCED)) {
            return;
        }
        timer.current = setTimeout(
            () => {
                timer.current = undefined;
                load();
            },
            readIn(Date.now(), last.current, document.hidden),
        );
    });
    return enabled ? state : NONE;
}

/** Keeps the count in front of the browser tab's title, on every page. */
export function useTitleCount(unread: number) {
    const text = badge(unread);
    useEffect(() => {
        const write = () => {
            const title = titleWithCount(document.title, text);
            if (title !== document.title) document.title = title;
        };
        write();
        // A navigation writes the new page's title.
        const seen = new MutationObserver(write);
        seen.observe(document.head, {
            childList: true,
            characterData: true,
            subtree: true,
        });
        return () => seen.disconnect();
    }, [text]);
}
