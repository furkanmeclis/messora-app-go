import type { SVGProps } from 'react';
import { cn } from '@/lib/utils';
import { FIRST, SECOND } from '@/lib/ora-mono';
import type { OraState } from '@/lib/ora-state';

export { OraMono } from '@/lib/ora-mono';

// The owner's approved drawings (issue #285): shapes, proportions and
// colours stay as they are. Two arcs that complete each other, and the dot
// of the Messora logo.
const GREEN = '#2DD4A7';
const AMBER = '#F5A524';
const RED = '#DC3E42';

function Arcs({
    className,
    opacity,
}: {
    className?: string;
    opacity?: number;
}) {
    return (
        <g
            fill="none"
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity={opacity}
            className={className}
        >
            <path
                d={FIRST}
                className="stroke-[#3B4CCA] dark:stroke-[#7C8AF7]"
            />
            <path
                d={SECOND}
                className="stroke-[#8E9AF0] dark:stroke-[#4C5BD6]"
            />
        </g>
    );
}

/** The logo in its colours. Decorative: the name stands beside it. */
export function OraLogo(props: SVGProps<SVGSVGElement>) {
    return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden {...props}>
            <Arcs />
            <circle cx="12" cy="12" r="2.5" fill={GREEN} />
        </svg>
    );
}

function Mark({
    fill,
    className,
    children,
}: {
    fill: string;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <g className={className}>
            <g transform="translate(12 12) scale(.76) translate(-12 -12)">
                <circle cx="12" cy="12" r="4.5" fill={fill} />
                {children}
            </g>
        </g>
    );
}

const CENTRE: Record<OraState, React.ReactNode> = {
    idle: (
        <circle
            cx="12"
            cy="12"
            r="2.4"
            className="fill-[#9AA0AB] dark:fill-[#8A909C]"
        />
    ),
    working: <circle cx="12" cy="12" r="2.4" fill={GREEN} />,
    question: (
        <Mark fill={AMBER} className="ora-breathe">
            <path
                d="M10.5 10.7a1.55 1.55 0 1 1 2.2 1.4c-.5.25-.7.5-.7 1"
                fill="none"
                stroke="#3A2400"
                strokeWidth="1.25"
                strokeLinecap="round"
            />
            <circle cx="12" cy="14.7" r=".78" fill="#3A2400" />
        </Mark>
    ),
    approval: (
        <Mark fill={AMBER}>
            <path
                d="M12 9.5v3"
                stroke="#3A2400"
                strokeWidth="1.45"
                strokeLinecap="round"
            />
            <circle cx="12" cy="14.5" r=".86" fill="#3A2400" />
        </Mark>
    ),
    news: (
        <>
            <circle
                cx="12"
                cy="12"
                r="2.4"
                fill="none"
                stroke={GREEN}
                strokeWidth=".9"
                className="ora-wave"
            />
            <circle cx="12" cy="12" r="2.4" fill={GREEN} />
        </>
    ),
    done: (
        <Mark fill={GREEN}>
            <path
                d="M10 12.1l1.4 1.4 2.7-2.9"
                fill="none"
                stroke="#053B2D"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </Mark>
    ),
    problem: (
        <Mark fill={RED}>
            <path
                d="M10.5 10.5l3 3M13.5 10.5l-3 3"
                stroke="#FFFFFF"
                strokeWidth="1.4"
                strokeLinecap="round"
            />
        </Mark>
    ),
    off: (
        <circle
            cx="12"
            cy="12"
            r="2"
            fill="none"
            strokeWidth="1.2"
            className="stroke-[#9AA0AB] dark:stroke-[#8A909C]"
        />
    ),
};

/**
 * The live icon: one of eight states. Never under 16 px. The words of a
 * state (assistant.state.*) belong to the button around it. Its movements
 * are in globals.css; with reduced motion nothing moves.
 */
export function OraLive({
    state,
    className,
}: {
    state: OraState;
    className?: string;
}) {
    return (
        <svg
            viewBox="0 0 24 24"
            aria-hidden
            data-ora-state={state}
            className={cn('size-5 shrink-0 overflow-visible', className)}
        >
            <Arcs
                className={state === 'working' ? 'ora-turn' : undefined}
                opacity={state === 'off' ? 0.4 : undefined}
            />
            {CENTRE[state]}
        </svg>
    );
}
