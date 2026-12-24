'use client';

import { useEffect, useState } from 'react';
import { BrandMark } from '@/components/brand';
import { cn } from '@/lib/utils';

export function initials(name: string) {
    return name
        .split(/\s+/)
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toLocaleUpperCase('tr');
}

/** How often and how long after a failure the logo is asked for again. */
const RETRIES = 3;
const RETRY_MS = 5_000;

/**
 * A workspace's logo; Messora's mark without one. A logo that does not load
 * is asked for again and meanwhile gives way to the name's initials, never
 * to Messora's mark: the workspace has a logo, it is only late.
 */
export function OrgMark({
    src,
    name,
    fallback = 'brand',
    className,
}: {
    src?: string | null;
    name: string;
    /** What stands in for a missing logo. */
    fallback?: 'brand' | 'initials';
    className?: string;
}) {
    const [failure, setFailure] = useState<{
        src: string;
        tries: number;
        waiting: boolean;
    }>();
    const failed = failure && failure.src === src ? failure : undefined;
    const broken = failed?.waiting ?? false;
    useEffect(() => {
        if (!failed?.waiting || failed.tries > RETRIES) return;
        const id = setTimeout(
            () => setFailure({ ...failed, waiting: false }),
            RETRY_MS * failed.tries,
        );
        return () => clearTimeout(id);
    }, [failed]);

    if (src && !broken) {
        return (
            // A same-origin image of unknown size; next/image adds nothing.
            // eslint-disable-next-line @next/next/no-img-element
            <img
                key={`${src}:${failed?.tries ?? 0}`}
                src={src}
                alt=""
                onError={() =>
                    setFailure({
                        src,
                        tries: (failed?.tries ?? 0) + 1,
                        waiting: true,
                    })
                }
                className={cn('rounded-lg object-contain', className)}
            />
        );
    }
    if (!src && fallback === 'brand')
        return <BrandMark className={className} />;
    return (
        <span
            aria-hidden
            className={cn(
                'flex items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary',
                className,
            )}
        >
            {initials(name)}
        </span>
    );
}
