import { useCallback, useEffect, useSyncExternalStore } from 'react';

/**
 * Panels that sit beside the page (side drawers, the pinned assistant)
 * instead of on top of it. Each reports its width here; SidebarInset reads
 * the sum from two CSS variables and gives the room up. A panel that would
 * leave the page less than MIN_PAGE floats over it, without dimming.
 */
export type Dock = 'assistant' | 'sheet';

/** The page keeps at least this much (px). */
export const MIN_PAGE = 480;
/** From this window width panels open beside the page. */
export const BESIDE_QUERY = '(min-width: 1024px)';

const GAP = 8;
const open: Record<Dock, Map<HTMLElement, number>> = {
    assistant: new Map(),
    sheet: new Map(),
};

/** The room each panel gets: the assistant first, then the drawer. */
export function dockWidths(
    available: number,
    assistant: number,
    sheet: number,
    min = MIN_PAGE,
): Record<Dock, number> {
    const a = assistant && available - assistant >= min ? assistant : 0;
    const s = sheet && available - a - sheet >= min ? sheet : 0;
    return { assistant: a, sheet: s };
}

function apply() {
    const inset = document.querySelector<HTMLElement>(
        '[data-slot="sidebar-inset"]',
    );
    const widest = (d: Dock) => Math.max(0, ...open[d].values());
    const widths = dockWidths(
        inset?.offsetWidth ?? 0,
        widest('assistant'),
        widest('sheet'),
    );
    for (const d of ['assistant', 'sheet'] as const) {
        document.documentElement.style.setProperty(
            `--dock-${d}`,
            `${widths[d]}px`,
        );
    }
}

/** Makes room for `el` beside the page while it is open and `active`. */
export function useDock(
    dock: Dock,
    el: HTMLElement | null,
    active: boolean,
    /** What the page needs next to it; with less the panel floats. */
    min = MIN_PAGE,
) {
    useEffect(() => {
        if (!el || !active) return;
        const measure = () => {
            // A closing panel gives its room back while it slides out.
            const room =
                document.querySelector<HTMLElement>(
                    '[data-slot="sidebar-inset"]',
                )?.offsetWidth ?? 0;
            if (el.dataset.state === 'closed' || room - el.offsetWidth < min)
                open[dock].delete(el);
            else open[dock].set(el, el.offsetWidth + GAP);
            apply();
        };
        measure();
        const size = new ResizeObserver(measure);
        size.observe(el);
        const inset = document.querySelector('[data-slot="sidebar-inset"]');
        if (inset) size.observe(inset, { box: 'border-box' });
        const state = new MutationObserver(measure);
        state.observe(el, { attributeFilter: ['data-state'] });
        return () => {
            size.disconnect();
            state.disconnect();
            open[dock].delete(el);
            apply();
        };
    }, [dock, el, active, min]);
}

/** True where panels open beside the page. Server render assumes so. */
export function useBeside(
    /** Another window width (px) for pages that need more room. */
    from?: number,
): boolean {
    const query = from ? `(min-width: ${from}px)` : BESIDE_QUERY;
    const subscribe = useCallback(
        (onChange: () => void) => {
            const mql = window.matchMedia(query);
            mql.addEventListener('change', onChange);
            return () => mql.removeEventListener('change', onChange);
        },
        [query],
    );
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(query).matches,
        () => true,
    );
}
