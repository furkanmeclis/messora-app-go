'use client';

import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

/* Badges shared by the operations pages (Phase 18 P12). */

const GOOD = 'border-success/40 bg-success/10 text-success';
const WARN = 'border-warning/40 bg-warning/10 text-warning';
const BAD = 'border-destructive/40 bg-destructive/10 text-destructive';
const INFO = 'border-primary/40 bg-primary/10 text-primary';

export function toneOf(
    level: string,
): 'good' | 'warn' | 'bad' | 'info' | 'none' {
    switch (level) {
        case 'operational':
        case 'ok':
        case 'sent':
        case 'resolved':
        case 'completed':
            return 'good';
        case 'degraded':
        case 'warn':
        case 'warning':
        case 'partial_outage':
        case 'quiet_hours':
        case 'cooldown':
        case 'monitoring':
        case 'identified':
            return 'warn';
        case 'major_outage':
        case 'fail':
        case 'failed':
        case 'critical':
        case 'open':
        case 'investigating':
            return 'bad';
        case 'maintenance':
        case 'scheduled':
        case 'in_progress':
        case 'info':
            return 'info';
    }
    return 'none';
}

export function ToneBadge({
    level,
    children,
    className,
    ...rest
}: {
    level: string;
    children: React.ReactNode;
    className?: string;
} & Omit<React.ComponentProps<typeof Badge>, 'children'>) {
    const tone = toneOf(level);
    return (
        <Badge
            variant="outline"
            className={cn(
                tone === 'good' && GOOD,
                tone === 'warn' && WARN,
                tone === 'bad' && BAD,
                tone === 'info' && INFO,
                className,
            )}
            {...rest}
        >
            {children}
        </Badge>
    );
}

export function LevelBadge({ level }: { level: Schemas['StatusLevel'] }) {
    const t = useT();
    return (
        <ToneBadge level={level} data-level={level}>
            {t(`ops.level.${level}`)}
        </ToneBadge>
    );
}
