import { useCallback, useEffect, useRef, useState } from 'react';
import {
    RESYNCED,
    useRealtimeEvents,
    useRealtimeState,
} from '@/components/realtime';
import { badge } from '@/lib/notifications';
import type { Schemas } from '@/lib/types';
import { changesUnread, readIn, titleWithCount } from '@/lib/unread';

type Unread = Schemas['UnreadConversations'];

const NONE: Unread = { unread: 0, department_ids: [] };

/**
 * Open conversations with unread messages the member may see, live over the
 * panel's connection: read again when one changes and after a reconnect.
 * Many changes at once (the answers to a campaign) are one read.
 */
export function useUnreadConversations(enabled: boolean): Unread {
    const [state, setState] = useState(NONE);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const last = useRef(0);

    const load = useCallback(() => {
        last.current = Date.now();
        fetch('/bff/unread-conversations', { cache: 'no-store' })
            .then((res) => res.json() as Promise<{ data?: Unread }>)
            // A failed read keeps the last number; the next change reads again.
            .then((out) => out.data && setState(out.data))
            .catch(() => {});
    }, []);

    // On the first connection and after each interruption.
    const connection = useRealtimeState();
    const connected = connection === 'connected';
    useEffect(() => {
        if (enabled) load();
    }, [enabled, connected, load]);
    useEffect(() => () => clearTimeout(timer.current), []);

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
