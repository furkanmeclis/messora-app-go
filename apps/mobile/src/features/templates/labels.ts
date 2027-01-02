import {
    Ban,
    CircleCheck,
    CirclePause,
    CircleX,
    Clock,
    FileText,
    Megaphone,
    PackageCheck,
    ShieldCheck,
    type LucideIcon,
} from 'lucide-react-native';

import type { MessageKey } from '@/i18n/translate';

import { STATUSES } from './draft';

type T = (k: MessageKey) => string;

/** Meta's categories in the order filters show them. */
export const CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const;

export function statusLabel(t: T, status: string): string {
    const s = status.toUpperCase();
    return (STATUSES as readonly string[]).includes(s) || s === 'DRAFT'
        ? t(`templates.statuses.${s}` as MessageKey)
        : status;
}

export function statusIcon(status: string): LucideIcon {
    switch (status.toUpperCase()) {
        case 'APPROVED':
            return CircleCheck;
        case 'PENDING':
        case 'IN_APPEAL':
            return Clock;
        case 'REJECTED':
            return CircleX;
        case 'PAUSED':
            return CirclePause;
        case 'DISABLED':
            return Ban;
        default:
            return FileText;
    }
}

export function categoryLabel(t: T, category: string): string {
    const c = category.toUpperCase();
    return (CATEGORIES as readonly string[]).includes(c)
        ? t(`templates.categories.${c}` as MessageKey)
        : category;
}

export function categoryIcon(category: string): LucideIcon {
    switch (category.toUpperCase()) {
        case 'UTILITY':
            return PackageCheck;
        case 'AUTHENTICATION':
            return ShieldCheck;
        default:
            return Megaphone;
    }
}

const REJECTIONS = [
    'ABUSIVE_CONTENT',
    'INCORRECT_CATEGORY',
    'INVALID_FORMAT',
    'PROMOTIONAL',
    'SCAM',
    'TAG_CONTENT_MISMATCH',
] as const;

/**
 * Why Meta rejected a template, in the person's language: what is wrong and
 * what to do. A reason the app does not know is shown as Meta sent it.
 */
export function rejectionText(t: T, reason: string): string {
    const r = reason.trim().toUpperCase();
    return (REJECTIONS as readonly string[]).includes(r)
        ? t(`templates.rejections.${r}` as MessageKey)
        : reason;
}
