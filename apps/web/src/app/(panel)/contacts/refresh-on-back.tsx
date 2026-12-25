'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Refreshes the page that is shown, when it asked for it. */
let refresh: (() => void) | null = null;
if (typeof window !== 'undefined') {
    // The router shows a remembered page within the event; a page it does
    // not remember is fetched anyway.
    window.addEventListener('popstate', () => setTimeout(() => refresh?.()));
    window.addEventListener('pageshow', (e) => {
        if (e.persisted) refresh?.();
    });
}

/**
 * Back and forward show the page as the browser remembers it; this fetches
 * it again, so nobody edits what others have changed since.
 */
export function RefreshOnBack() {
    const router = useRouter();
    useEffect(() => {
        const mine = () => router.refresh();
        refresh = mine;
        return () => {
            if (refresh === mine) refresh = null;
        };
    }, [router]);
    return null;
}
