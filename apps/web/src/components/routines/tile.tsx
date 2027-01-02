import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** The colours of Ora's work: dark enough to read on their own tint. */
const TONES = {
    primary: 'bg-primary/12 text-primary',
    orange: 'bg-orange-700/12 text-orange-700 dark:bg-orange-300/12 dark:text-orange-300',
    violet: 'bg-violet-700/12 text-violet-700 dark:bg-violet-300/12 dark:text-violet-300',
    cyan: 'bg-cyan-700/12 text-cyan-700 dark:bg-cyan-300/12 dark:text-cyan-300',
    pink: 'bg-pink-700/12 text-pink-700 dark:bg-pink-300/12 dark:text-pink-300',
    teal: 'bg-teal-700/12 text-teal-700 dark:bg-teal-300/12 dark:text-teal-300',
};

export type Tone = keyof typeof TONES;

/** An icon on its tint. Decorative: the words stand beside it. */
export function Tile({
    icon: Icon,
    tone,
    className,
}: {
    icon: LucideIcon;
    tone: Tone;
    className?: string;
}) {
    return (
        <span
            aria-hidden
            className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-xl',
                TONES[tone],
                className,
            )}
        >
            <Icon className="size-4.5" />
        </span>
    );
}
