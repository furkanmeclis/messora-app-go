'use client';

import { useEffect, useRef } from 'react';

/** Tells the open layers that the page itself is about to change. */
const FOLLOW = 'messora:layer-follow';

/** Whether a layer holds the current history entry. */
function inLayer(): boolean {
    return !!window.history.state?.layer;
}

/**
 * Opens a page from code in a layer that closes at the same time: the page
 * takes the layer's history entry.
 */
export function leaveLayer(
    router: {
        push: (href: string) => void;
        replace: (href: string) => void;
    },
    href: string,
) {
    if (!inLayer()) return router.push(href);
    window.dispatchEvent(new Event(FOLLOW));
    router.replace(href);
}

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
        const onFollow = () => {
            followed = true;
        };
        window.addEventListener('popstate', onPop);
        window.addEventListener(FOLLOW, onFollow);
        document.addEventListener('click', onClick, true);
        return () => {
            window.removeEventListener('popstate', onPop);
            window.removeEventListener(FOLLOW, onFollow);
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
