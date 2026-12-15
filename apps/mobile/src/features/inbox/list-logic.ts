import type { Schemas } from '@/api/client';
import type { ConversationFilters } from '@/api/keys';
import type { Translate } from '@/i18n/translate';

import { kindLabel, ticks } from './format';
import { legacyTemplateName } from './template-snapshot';
import { plainWhatsApp } from './wa-format';

type Conversation = Schemas['Conversation'];

/** The inbox's quick filters, one at a time (as WhatsApp's chips). */
export type InboxChip = 'all' | 'unread' | 'mine' | 'unassigned' | 'closing';

/**
 * The list query for the chips, the status menu, a label and the search.
 * "All" and "Unread" need `conversations.read_all`; without it they cover
 * the member's own conversations.
 */
export function chipFilters(
    chip: InboxChip,
    opts: {
        readAll: boolean;
        status: NonNullable<ConversationFilters['status']>;
        tagId?: string;
        q?: string;
    },
): ConversationFilters {
    const everyone = opts.readAll ? 'all' : 'me';
    return {
        assignee:
            chip === 'mine'
                ? 'me'
                : chip === 'unassigned'
                  ? 'unassigned'
                  : everyone,
        status: opts.status,
        ...(chip === 'unread' ? { unread: true } : {}),
        ...(chip === 'closing' ? { window: 'closing' as const } : {}),
        ...(opts.tagId ? { tagId: opts.tagId } : {}),
        ...(opts.q?.trim() ? { q: opts.q.trim() } : {}),
    };
}

/** The chips a member sees ("All" and "Unread" span the whole team). */
export function chipsFor(readAll: boolean): InboxChip[] {
    return readAll
        ? ['all', 'unread', 'mine', 'unassigned', 'closing']
        : ['mine', 'unread', 'unassigned', 'closing'];
}

/** The icon kind shown before a last-message preview. */
export type PreviewIcon =
    | 'image'
    | 'video'
    | 'audio'
    | 'document'
    | 'template'
    | 'location'
    | 'contacts'
    | 'sticker'
    | null;

export type RowPreview = {
    /** Delivery ticks of our own last message. */
    ticks: ReturnType<typeof ticks>;
    icon: PreviewIcon;
    text: string;
};

const ICONS = new Set<PreviewIcon>([
    'image',
    'video',
    'audio',
    'document',
    'template',
    'location',
    'contacts',
    'sticker',
]);

/**
 * The second line of a conversation row: ticks for our last message, an
 * icon for its kind and the text (a caption, the template's name, or the
 * kind's name when there is no text).
 */
export function rowPreview(
    t: Translate,
    last: Conversation['last_message'],
): RowPreview {
    if (!last) return { ticks: null, icon: null, text: '' };
    const type = last.type as PreviewIcon;
    const icon = ICONS.has(type) ? type : null;
    const outbound = last.direction === 'outbound';
    let text: string;
    if (last.type === 'template')
        text = legacyTemplateName(last.body) ?? last.body ?? '';
    else
        text = plainWhatsApp(last.body ?? '')
            .replace(/\s+/g, ' ')
            .trim();
    if (!text && last.type !== 'text') text = kindLabel(t, last.type);
    return {
        ticks: outbound ? ticks(last.status as never) : null,
        icon,
        text,
    };
}
