import { PersonAvatar } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

/** A customer's initials on a colour of their own. */
export function ContactAvatar({
    name,
    className,
}: {
    name: string;
    id: string;
    className?: string;
}) {
    return <PersonAvatar name={name} className={cn('size-9', className)} />;
}
