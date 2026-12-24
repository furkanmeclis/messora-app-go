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
        // A link in the layer closes it and leaves: going back then would
        // stop the navigation.
        let followed = false;
        const onClick = (e: MouseEvent) => {
            if ((e.target as Element | null)?.closest?.('a[href]'))
                followed = true;
        };
        window.addEventListener('popstate', onPop);
        document.addEventListener('click', onClick, true);
        return () => {
            window.removeEventListener('popstate', onPop);
            document.removeEventListener('click', onClick, true);
            // Still on our own entry (not Back, and no link was followed).
            if (
                !followed &&
                window.history.state?.layer === mark &&
                window.location.href === here
            )
                window.history.back();
        };
    }, [open]);
}
