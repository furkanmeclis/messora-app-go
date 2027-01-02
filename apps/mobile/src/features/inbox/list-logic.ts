import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import type { Schemas } from '@/api/client';
import { qk, type ConversationFilters } from '@/api/keys';
import type { Translate } from '@/i18n/translate';

import { kindLabel, ticks, unsupportedKind, unsupportedText } from './format';
import { legacyTemplateName } from './template-snapshot';
import { plainWhatsApp } from './wa-format';

type Conversation = Schemas['Conversation'];

/** The inbox's quick filters, one at a time (as WhatsApp's chips). */
export type InboxChip =
    'all' | 'unread' | 'mine' | 'waitingHuman' | 'unassigned' | 'closing';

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
                  : // Whoever may take one: the server knows.
                    chip === 'waitingHuman'
                    ? 'all'
                    : everyone,
        // Only open conversations wait.
        status: chip === 'waitingHuman' ? 'open' : opts.status,
        ...(chip === 'unread' ? { unread: true } : {}),
        ...(chip === 'waitingHuman' ? { ai: 'waiting_human' as const } : {}),
        ...(chip === 'closing' ? { window: 'closing' as const } : {}),
        ...(opts.tagId ? { tagId: opts.tagId } : {}),
        ...(opts.q?.trim() ? { q: opts.q.trim() } : {}),
    };
}

/** The chips a member sees ("All" and "Unread" span the whole team). */
export function chipsFor(readAll: boolean): InboxChip[] {
    return readAll
        ? ['all', 'unread', 'waitingHuman', 'mine', 'unassigned', 'closing']
        : ['mine', 'unread', 'waitingHuman', 'unassigned', 'closing'];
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
    const unsupported = unsupportedKind(last);
    if (unsupported) text = unsupportedText(t, unsupported);
    else if (last.type === 'template')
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

/** The fields of a conversation.updated event the visibility rule needs. */
export type VisibilityEvent = {
    conversation_id: string;
    department_id: string | null;
    assignee_id: string | null;
    routing_state: string;
};

export type VisibilityMe = {
    id: string;
    /** The ids of the departments the member belongs to. */
    departments: string[];
    /** conversations.read_all: everything stays. */
    readAll: boolean;
};

/**
 * Departments mode: whether row stays visible to the member after ev (the
 * panel's shouldDropRow, inverted). The server decides; this only drops a
 * row at once when an event shows it left the member's scope.
 */
export function visibleAfterEvent(
    row: { id: string },
    ev: VisibilityEvent,
    me: VisibilityMe,
): boolean {
    if (ev.conversation_id !== row.id || me.readAll) return true;
    if (ev.routing_state === 'pending') return false;
    if (ev.assignee_id === me.id) return true;
    // Without a department the usual rule: mine or nobody's.
    if (ev.department_id === null) return ev.assignee_id === null;
    return me.departments.includes(ev.department_id);
}

/**
 * Removes a conversation the member may no longer read from the local
 * (persisted) cache: its own entry, messages, notes and events, and its
 * rows in every cached list. Called when an event says it left the
 * member's scope or GET /conversations/{id} answers 404.
 */
export function purgeConversation(
    queryClient: QueryClient,
    ws: string,
    id: string,
    /** The open conversation's own query (it shows its 404) stays. */
    keepEntry = false,
) {
    if (keepEntry)
        for (const key of [
            qk.messages(ws, id),
            qk.notes(ws, id),
            qk.events(ws, id),
        ])
            queryClient.removeQueries({ queryKey: key });
    else queryClient.removeQueries({ queryKey: qk.conversation(ws, id) });
    queryClient.setQueriesData<
        InfiniteData<{ data: { id: string }[]; next?: string | null }>
    >(
        { queryKey: qk.conversations(ws) },
        (data) =>
            // The numbers of the chips live under the same key.
            data?.pages && {
                ...data,
                pages: data.pages.map((p) => ({
                    ...p,
                    data: p.data.filter((c) => c.id !== id),
                })),
            },
    );
}
