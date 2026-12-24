'use client';

import { useEffect, useRef } from 'react';

/**
 * The phone's Back closes an open layer (a panel or menu over the page)
 * instead of leaving the page under it: opening it adds a history entry,
 * closing it any other way takes that entry away again.
 */
export function useBackCloses(open: boolean, close: () => void) {
    const latest = useRef(close);
    useEffect(() => {
        latest.current = close;
    });
    useEffect(() => {
        if (!open) return;
        const mark = crypto.randomUUID();
        const here = window.location.href;
        window.history.pushState(
            { ...window.history.state, layer: mark },
            '',
            here,
        );
        const onPop = () => latest.current();
        window.addEventListener('popstate', onPop);
        return () => {
            window.removeEventListener('popstate', onPop);
            // Still on our own entry (not Back, and no link was followed).
            if (
                window.history.state?.layer === mark &&
                window.location.href === here
            )
                window.history.back();
        };
    }, [open]);
}
