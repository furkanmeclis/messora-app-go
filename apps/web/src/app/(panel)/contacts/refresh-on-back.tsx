'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

let wentBack = false;
if (typeof window !== 'undefined')
    window.addEventListener('popstate', () => {
        wentBack = true;
    });

/**
 * Back and forward show the page as the browser remembers it; this fetches
 * it again, so nobody edits what others have changed since.
 */
export function RefreshOnBack() {
    const router = useRouter();
    useEffect(() => {
        if (wentBack) router.refresh();
        wentBack = false;
        const onShow = (e: PageTransitionEvent) => {
            if (e.persisted) router.refresh();
        };
        window.addEventListener('pageshow', onShow);
        return () => window.removeEventListener('pageshow', onShow);
    }, [router]);
    return null;
}
