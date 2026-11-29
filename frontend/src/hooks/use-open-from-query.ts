'use client';

import { useEffect } from 'react';

/**
 * Opens a create dialog when the page was opened with ?<name>=1 (the
 * command palette's quick actions link to e.g. /contacts?new=1), then
 * drops the parameter so a reload or the back button does not open it
 * again.
 */
export function useOpenFromQuery(open: (o: boolean) => void, name = 'new') {
    useEffect(() => {
        const url = new URL(window.location.href);
        if (url.searchParams.get(name) !== '1') return;
        url.searchParams.delete(name);
        window.history.replaceState(window.history.state, '', url);
        open(true);
    }, [open, name]);
}
