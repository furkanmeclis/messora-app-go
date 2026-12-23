import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { statusTone } from '@/lib/inbox-departments';
import { initials } from '@/lib/people';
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
            <Avatar size={size} aria-hidden>
                <AvatarFallback
                    className={cn(
                        'font-medium',
                        size === 'sm'
                            ? 'group-data-[size=sm]/avatar:text-[10px]'
                            : 'text-xs',
                    )}
                >
                    {initials(name)}
                </AvatarFallback>
            </Avatar>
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
