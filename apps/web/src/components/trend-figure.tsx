import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TrendTone = 'good' | 'bad' | 'neutral';

/**
 * One figure of the last days against the days before: the value large,
 * the change under it, coloured by whether it is good news. Used by the
 * workspace home and the platform admin's "Today".
 */
export function TrendFigure({
    label,
    value,
    change,
    tone,
    direction,
    id,
    note,
}: {
    label: string;
    value: string;
    /** "+12%", "20% faster"; absent when there is nothing to compare. */
    change?: string;
    tone: TrendTone;
    /** Which way the value moved (the arrow); by default from the tone. */
    direction?: 'up' | 'down' | 'flat';
    /** Names the figure for tests (data-figure). */
    id?: string;
    /** A second, quieter line under the value (another currency). */
    note?: string;
}) {
    const way =
        direction ??
        (tone === 'neutral' ? 'flat' : tone === 'good' ? 'up' : 'down');
    const Icon =
        way === 'flat' ? Minus : way === 'up' ? ArrowUpRight : ArrowDownRight;
    return (
        <div
            className="flex min-w-0 flex-col gap-1 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
            data-testid="trend-figure"
            data-figure={id}
            data-tone={tone}
        >
            <span className="truncate text-xs text-muted-foreground">
                {label}
            </span>
            <span className="text-2xl leading-tight font-semibold tracking-tight break-words tabular-nums">
                {value}
            </span>
            {note && (
                <span className="truncate text-xs text-muted-foreground tabular-nums">
                    {note}
                </span>
            )}
            {change && (
                <span
                    className={cn(
                        'flex min-w-0 items-center gap-1 text-xs font-medium',
                        tone === 'good' && 'text-success',
                        tone === 'bad' && 'text-destructive',
                        tone === 'neutral' && 'text-muted-foreground',
                    )}
                >
                    <Icon aria-hidden className="size-3.5 shrink-0" />
                    <span className="truncate">{change}</span>
                </span>
            )}
        </div>
    );
}
