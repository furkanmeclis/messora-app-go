'use client';

import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { Translate } from '@/i18n/translate';
import { STATUS_TONE, TEMPLATE_STATUS_ICON } from '@/lib/status-icons';
import { TEMPLATE_STATUSES } from '@/lib/templates';
import type { Template } from '@/lib/types';

export const CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const;
type Category = (typeof CATEGORIES)[number];
const QUALITIES = ['HIGH', 'MEDIUM', 'LOW', 'GREEN', 'YELLOW', 'RED'] as const;

/** A Meta status in the user's language; unknown values as Meta sends them. */
export function statusLabel(t: Translate, value: string): string {
    const s = value.toUpperCase();
    return (TEMPLATE_STATUSES as readonly string[]).includes(s)
        ? t(`templates.statuses.${s as (typeof TEMPLATE_STATUSES)[number]}`)
        : s.charAt(0) + s.slice(1).toLowerCase();
}

/** A template category as the builder names it: "Marketing". */
export function categoryLabel(t: Translate, value: string): string {
    const c = value.toUpperCase();
    return (CATEGORIES as readonly string[]).includes(c)
        ? t(`templates.categories.${c as Category}`)
        : c.toLowerCase();
}

export function qualityLabel(t: Translate, value: string): string {
    const q = value.toUpperCase();
    return (QUALITIES as readonly string[]).includes(q)
        ? t(`templates.list.qualities.${q as (typeof QUALITIES)[number]}`)
        : q.toLowerCase();
}

export const isRejected = (x: Template) =>
    x.status.toUpperCase() === 'REJECTED';

/** A rejected template is never sent, so its quality says nothing. */
export const hasQuality = (x: Template) =>
    !isRejected(x) &&
    !!x.quality_score &&
    x.quality_score.toUpperCase() !== 'UNKNOWN';

export function TemplateStatusBadge({ status }: { status: string }) {
    const t = useT();
    const s = status.toUpperCase();
    const bad = s === 'REJECTED' || s === 'DISABLED';
    const Icon = TEMPLATE_STATUS_ICON[s];
    return (
        <Badge variant={bad ? 'destructive' : 'outline'} data-status={s}>
            {Icon && <Icon className={bad ? undefined : STATUS_TONE[s]} />}
            {statusLabel(t, s)}
        </Badge>
    );
}
