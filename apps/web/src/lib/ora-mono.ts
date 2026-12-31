import { createElement, forwardRef } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

/** The two arcs of Ora's drawing (components/ora/ora-icon.tsx). */
export const FIRST = 'M19.518 9.264A8 8 0 0 1 8.849 19.353';
export const SECOND = 'M4.482 14.736A8 8 0 0 1 15.151 4.647';

/**
 * Ora's logo in one colour, wherever a lucide icon goes (the sidebar, the
 * palette). Without JSX: lib/navigation.ts is loaded by node's test runner.
 */
export const OraMono = forwardRef<SVGSVGElement, LucideProps>(function OraMono(
    { size = 24, ...props },
    ref,
) {
    // The drawing keeps its own line width, whatever an icon is asked for.
    const rest = { ...props };
    delete rest.absoluteStrokeWidth;
    return createElement(
        'svg',
        {
            ref,
            width: size,
            height: size,
            viewBox: '0 0 24 24',
            'aria-hidden': true,
            ...rest,
            fill: 'none',
            strokeWidth: 3.2,
            strokeLinecap: 'round',
        },
        createElement('path', { d: FIRST, stroke: 'currentColor' }),
        createElement('path', { d: SECOND, stroke: 'currentColor' }),
        createElement('circle', {
            cx: 12,
            cy: 12,
            r: 2.5,
            fill: 'currentColor',
        }),
    );
}) as LucideIcon;
