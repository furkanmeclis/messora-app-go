'use client';

import { useEffect, useRef } from 'react';

/**
 * A ref for a navigation strip that scrolls sideways on phones: the current
 * page's entry is brought into view (only the strip moves, not the page).
 */
export function useActiveInView<T extends HTMLElement>(current: string) {
    const ref = useRef<T>(null);
    useEffect(() => {
        const strip = ref.current;
        const on = strip?.querySelector<HTMLElement>('[aria-current="page"]');
        if (!strip || !on || strip.scrollWidth <= strip.clientWidth) return;
        const s = strip.getBoundingClientRect();
        const a = on.getBoundingClientRect();
        strip.scrollLeft += a.left - s.left - (s.width - a.width) / 2;
    }, [current]);
    return ref;
}
