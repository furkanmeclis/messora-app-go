'use client';

import { useEffect } from 'react';
import { useDebouncedRefresh, useRealtimeEvents } from '@/components/realtime';
import { ticketChanged } from '@/lib/realtime-sync';

/**
 * Keeps a page of support tickets current: it is rendered again when a
 * ticket changes (only `ticketId`, when given). The refresh keeps what is
 * typed in the page's forms.
 */
export function SupportLive({ ticketId }: { ticketId?: string }) {
    const refresh = useDebouncedRefresh(300, ticketId ? 0 : 2_000);
    useRealtimeEvents((channel, e) => {
        if (ticketChanged(channel, e, ticketId)) refresh();
    });
    return null;
}

const SEEN = 'messora:support-seen';

/** Tells the help menu's badge that a ticket's replies were shown (the
 * server marks them read when it renders the ticket). */
export function useTicketSeen(shown: string) {
    useEffect(() => {
        window.dispatchEvent(new Event(SEEN));
    }, [shown]);
}

/** Calls fn when a ticket's replies were shown on this page. */
export function useOnTicketSeen(fn: () => void) {
    useEffect(() => {
        window.addEventListener(SEEN, fn);
        return () => window.removeEventListener(SEEN, fn);
    }, [fn]);
}
