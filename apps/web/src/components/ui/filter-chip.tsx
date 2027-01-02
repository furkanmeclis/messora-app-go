import * as React from 'react';
import { cn } from 'cn';
import { Slot } from 'radix-ui';

/**
 * A filter above a list: an icon, its name and how many it holds
 * ("All 24"). A toggle button, or with `asChild` the link inside it; the
 * link then says itself which one is open (`aria-current`).
 */
function FilterChip({
    className,
    icon,
    count,
    selected = false,
    asChild = false,
    children,
    ...props
}: React.ComponentProps<'button'> & {
    icon?: React.ReactNode;
    /** Left out while unknown. */
    count?: number | null;
    selected?: boolean;
    asChild?: boolean;
}) {
    const Comp = asChild ? Slot.Root : 'button';
    return (
        <Comp
            data-slot="filter-chip"
            data-selected={selected || undefined}
            {...(asChild
                ? {}
                : { type: 'button' as const, 'aria-pressed': selected })}
            className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none select-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 pointer-coarse:min-h-9 data-selected:border-transparent data-selected:bg-accent data-selected:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
                className,
            )}
            {...props}
        >
            {icon}
            <Slot.Slottable>{children}</Slot.Slottable>
            {count != null && (
                <span className="text-xs font-normal tabular-nums opacity-80">
                    {count}
                </span>
            )}
        </Comp>
    );
}

export { FilterChip };
