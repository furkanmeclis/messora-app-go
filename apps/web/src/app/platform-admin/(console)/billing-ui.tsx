import { cn } from '@/lib/utils';

/** A number on the revenue page. */
export function Stat({
    label,
    value,
    note,
    testId,
    tone,
}: {
    label: string;
    value: string;
    /** A second line under the value. */
    note?: string;
    testId?: string;
    tone?: 'warning';
}) {
    return (
        <div className="rounded-2xl border bg-card p-4 shadow-xs">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div
                className={cn(
                    'mt-1 text-2xl font-semibold tracking-tight',
                    tone === 'warning' && 'text-warning',
                )}
                data-testid={testId}
            >
                {value}
            </div>
            {note && (
                <div className="text-xs text-muted-foreground">{note}</div>
            )}
        </div>
    );
}
