'use client';

import type { CSSProperties, ReactNode } from 'react';
import {
    Ban,
    CheckCheck,
    CircleHelp,
    CircleSlash,
    Clock,
    LogOut,
    Meh,
    MessageCircleReply,
    MailOpen,
    Send,
    ShieldCheck,
    ThumbsDown,
    ThumbsUp,
    TriangleAlert,
    Users,
    type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/** One colour and icon per figure, the same in cards, bars and charts. */
export const TONES: Record<string, { color: string; icon: LucideIcon }> = {
    audience: { color: 'var(--primary)', icon: Users },
    eligible: { color: 'var(--primary)', icon: ShieldCheck },
    blocked: { color: 'var(--warning)', icon: Ban },
    pending: { color: 'var(--muted-foreground)', icon: Clock },
    retry_waiting: { color: 'var(--warning)', icon: Clock },
    sent: { color: 'var(--chart-1)', icon: Send },
    delivered: { color: 'var(--chart-2)', icon: CheckCheck },
    read: { color: 'var(--chart-5)', icon: MailOpen },
    replied: { color: 'var(--warning)', icon: MessageCircleReply },
    positive: { color: 'var(--success)', icon: ThumbsUp },
    neutral: { color: 'var(--muted-foreground)', icon: Meh },
    negative: { color: 'var(--chart-3)', icon: ThumbsDown },
    opted_out: { color: 'var(--chart-4)', icon: LogOut },
    failed: { color: 'var(--destructive)', icon: TriangleAlert },
    rejected: { color: 'var(--destructive)', icon: CircleSlash },
    unknown: { color: 'var(--warning)', icon: CircleHelp },
    skipped: { color: 'var(--muted-foreground)', icon: Ban },
};

const OTHER = { color: 'var(--muted-foreground)', icon: CircleHelp };

export function toneOf(key: string) {
    return TONES[key] ?? OTHER;
}

/** Sets --tone for the elements inside. */
export function toneStyle(color: string): CSSProperties {
    return { '--tone': color } as CSSProperties;
}

/** The icon on a tinted square, in the --tone around it. */
export function ToneIcon({
    icon: Icon,
    className,
}: {
    icon: LucideIcon;
    className?: string;
}) {
    return (
        <span
            aria-hidden
            className={cn(
                'grid size-9 shrink-0 place-items-center rounded-lg bg-(--tone)/15 text-(--tone)',
                className,
            )}
        >
            <Icon className="size-4.5" />
        </span>
    );
}

/** A tinted card with a coloured edge. */
export function ToneCard({
    color,
    className,
    children,
    ...props
}: {
    color: string;
    className?: string;
    children: ReactNode;
} & Omit<React.ComponentProps<'div'>, 'color'>) {
    return (
        <div
            style={toneStyle(color)}
            className={cn(
                'relative min-w-0 overflow-hidden rounded-xl border border-(--tone)/25 bg-linear-to-br from-(--tone)/12 to-(--tone)/3 p-4',
                className,
            )}
            {...props}
        >
            {children}
        </div>
    );
}

/** A plain panel for a chart or a table inside the analysis center. */
export function Panel({
    title,
    badge,
    hint,
    className,
    children,
}: {
    title: ReactNode;
    badge?: ReactNode;
    hint?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    return (
        <section
            className={cn(
                'min-w-0 space-y-4 rounded-xl border bg-card p-4',
                className,
            )}
        >
            <div className="space-y-1">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                    {title}
                    {badge}
                </h3>
                {hint && (
                    <p className="text-xs text-muted-foreground">{hint}</p>
                )}
            </div>
            {children}
        </section>
    );
}

/** A share as a coloured bar; the text next to it says the same. */
export function Bar({
    share,
    className,
}: {
    share: number;
    className?: string;
}) {
    const width = Math.max(0, Math.min(1, share)) * 100;
    return (
        <div
            aria-hidden
            className={cn(
                'h-1.5 w-full overflow-hidden rounded-full bg-(--tone)/15',
                className,
            )}
        >
            <div
                className="h-full rounded-full bg-(--tone) transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${width}%`, minWidth: share > 0 ? 4 : 0 }}
            />
        </div>
    );
}
