import { cn } from '@/lib/utils';

/**
 * ClickFix's mark in its own shapes and colours (its brand files): the green
 * tile on light surfaces, the ink circle on dark ones.
 */
export function ClickfixMark({ className }: { className?: string }) {
    return (
        <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a small static file */}
            <img
                src="/partners/clickfix-tile-green.svg"
                alt=""
                className={cn('size-8 shrink-0 dark:hidden', className)}
            />
            {/* eslint-disable-next-line @next/next/no-img-element -- a small static file */}
            <img
                src="/partners/clickfix-circle-ink.svg"
                alt=""
                className={cn('hidden size-8 shrink-0 dark:block', className)}
            />
        </>
    );
}
