'use client';

import { cn } from '@/lib/utils';
import { useInboxState } from './inbox-live';

/** One side of the inbox: on a narrow screen the list or the conversation. */
export function InboxPane({
    of,
    ...props
}: { of: 'list' | 'thread' } & React.ComponentProps<'section'>) {
    const { selected } = useInboxState();
    return (
        <section
            {...props}
            className={cn(
                'min-h-0 min-w-0',
                of === 'list' && 'flex flex-col border-r',
                of === 'list' && selected && 'hidden lg:flex',
                of === 'thread' && !selected && 'hidden lg:block',
            )}
        />
    );
}
