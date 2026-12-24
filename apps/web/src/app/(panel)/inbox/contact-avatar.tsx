import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

const TONES = [
    'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    'bg-teal-500/15 text-teal-700 dark:text-teal-300',
];

function initials(name: string): string {
    const parts = name.replace(/^\+/, '').trim().split(/\s+/);
    if (/^\d/.test(parts[0] ?? '')) return '#';
    return (
        ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toLocaleUpperCase(
            'tr',
        ) || '?'
    );
}

/** A customer's initials on a colour of their own. */
export function ContactAvatar({
    name,
    id,
    className,
}: {
    name: string;
    id: string;
    className?: string;
}) {
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return (
        <Avatar className={cn('size-9', className)}>
            <AvatarFallback
                className={cn('text-xs font-semibold', TONES[h % TONES.length])}
            >
                {initials(name)}
            </AvatarFallback>
        </Avatar>
    );
}
