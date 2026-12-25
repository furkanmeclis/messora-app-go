'use client';

import { useEffect } from 'react';

/** Window event: this tab's person is signed in again (in another tab). */
export const SIGNED_IN = 'messora:signed-in';

/**
 * Keeps the tabs of one browser on the same account. They share one session:
 * when another tab signs in as someone else or moves to another workspace,
 * this one reloads instead of showing the previous one's pages.
 */
export function TabIdentity({ identity }: { identity: string }) {
    useEffect(() => {
        if (typeof BroadcastChannel === 'undefined') return;
        const tabs = new BroadcastChannel('messora-identity');
        tabs.onmessage = (e) => {
            if (e.data === identity) window.dispatchEvent(new Event(SIGNED_IN));
            else window.location.reload();
        };
        tabs.postMessage(identity);
        return () => tabs.close();
    }, [identity]);
    return null;
}
