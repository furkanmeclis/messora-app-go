import * as React from 'react';
import { ChevronRightIcon } from 'lucide-react';
import { cn } from 'cn';
import { Slot } from 'radix-ui';

/**
 * A row of a list: an `IconBox` or an avatar, a name with a line below it,
 * and at the end a status. `asChild` takes the link or button the row is
 * (`<ListRow asChild title="…"><Link href="…" /></ListRow>`); `chevron` says
 * that it leads somewhere.
 */
function ListRow({
    className,
    leading,
    title,
    description,
    trailing,
    chevron = false,
    asChild = false,
    children,
    ...props
}: Omit<React.ComponentProps<'div'>, 'title'> & {
    leading?: React.ReactNode;
    title: React.ReactNode;
    description?: React.ReactNode;
    trailing?: React.ReactNode;
    chevron?: boolean;
    asChild?: boolean;
}) {
    const body = (
        <>
            {leading}
            <span className="grid min-w-0 flex-1 gap-0.5 text-left">
                <span className="font-medium wrap-anywhere">{title}</span>
                {description && (
                    <span className="text-xs wrap-anywhere text-muted-foreground">
                        {description}
                    </span>
                )}
            </span>
            {trailing}
            {chevron && (
                <ChevronRightIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                />
            )}
        </>
    );
    const shared = {
        'data-slot': 'list-row',
        className: cn(
            'flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-sm',
            asChild &&
                'rounded-lg transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50',
            className,
        ),
        ...props,
    };
    if (asChild && React.isValidElement(children))
        return (
            <Slot.Root {...shared}>
                {React.cloneElement(children, undefined, body)}
            </Slot.Root>
        );
    return <div {...shared}>{body}</div>;
}

export { ListRow };
