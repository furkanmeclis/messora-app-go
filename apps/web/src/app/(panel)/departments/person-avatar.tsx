import { PersonAvatar as Initials } from '@/components/ui/avatar';
import { statusTone } from '@/lib/inbox-departments';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

/** A member's initials, with a dot for their status when it is known. */
export function PersonAvatar({
    name,
    status,
    size = 'default',
    className,
}: {
    name: string;
    status?: Schemas['MemberStatusValue'];
    size?: 'default' | 'sm';
    className?: string;
}) {
    return (
        <span className={cn('relative inline-flex shrink-0', className)}>
            <Initials name={name} size={size} aria-hidden />
            {status && (
                <span
                    aria-hidden
                    className={cn(
                        'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-background',
                        statusTone(status),
                    )}
                />
            )}
        </span>
    );
}
