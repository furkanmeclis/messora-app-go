import 'server-only';

import { getLocale } from '@/i18n/server';
import { api, ApiError } from './api';
import {
    CORE,
    DETAILS,
    type Part,
    type ThreadData,
    type ThreadPatch,
} from '@/lib/inbox-live';
import { inboxApiQuery, parseInboxFilters } from '@/lib/inbox-filters';
import type {
    AIDraft,
    Contact,
    Conversation,
    ConversationActivity,
    ConversationAutomationRun,
    ConversationEvent,
    ConversationHandoff,
    ConversationNote,
    InboxMessage,
    Note,
    QuickReply,
    Schemas,
    Template,
} from '@/lib/types';

/** What each part is read with; without it the part stays empty. */
const NEEDS: Partial<Record<Part, string>> = {
    templates: 'templates.read',
    quickReplies: 'quick_replies.read',
    tickets: 'tickets.read',
    orders: 'commerce.read',
    cards: 'contact_cards.read',
    contact: 'contacts.read',
    notes: 'contacts.read',
};

/** The parts a member with these permissions cannot read. */
export const partsWithout = (perms: string[]) =>
    (Object.keys(NEEDS) as Part[]).filter((p) => !perms.includes(NEEDS[p]!));

/** The API's query of the list's own parameters (the page's address). */
export const inboxListQuery = (ui: string) =>
    inboxApiQuery(
        parseInboxFilters(Object.fromEntries(new URLSearchParams(ui))),
    );

/** The list's filters as the API takes them in the body of a bulk action. */
export function bulkFilter(ui: string): Schemas['ConversationFilter'] {
    const q = inboxListQuery(ui);
    q.delete('limit');
    return Object.fromEntries(
        [...q].map(([k, v]) => [k, v === 'true' && k !== 'q' ? true : v]),
    ) as Schemas['ConversationFilter'];
}

/**
 * Reads parts of a conversation; null when it is not visible. A part that
 * cannot be read now is left out (the browser keeps what it has; `missed`
 * names those to ask for again), one that does not exist or is not allowed
 * is empty.
 */
export async function loadParts(
    id: string,
    parts: readonly Part[],
    known: { account?: string; contact?: string },
    live?: { signal: AbortSignal },
): Promise<ThreadPatch | null> {
    const base = `/conversations/${id}`;
    const get = <T>(path: string) =>
        api<T>(path, live && { ...live, patient: false });
    const part = async <T>(
        path: string,
        empty: ThreadPatch,
        patch: (data: T, next?: string) => ThreadPatch,
    ): Promise<ThreadPatch> => {
        try {
            const r = await get<T>(path);
            return patch(r.data, r.nextCursor);
        } catch (err) {
            if (!(err instanceof ApiError)) return {};
            // Asked for again (missed).
            if (err.status === 429) throw err;
            return err.status >= 400 && err.status < 500 ? empty : {};
        }
    };
    const read: Record<Part, () => Promise<ThreadPatch>> = {
        conversation: async () => ({
            conversation: (await get<Conversation>(base)).data,
        }),
        messages: async () => {
            const r = await get<InboxMessage[]>(`${base}/messages?limit=50`);
            return { messages: r.data, nextCursor: r.nextCursor };
        },
        events: () =>
            part<ConversationEvent[]>(
                `${base}/events`,
                { events: [] },
                (events) => ({ events }),
            ),
        convNotes: () =>
            part<ConversationNote[]>(
                `${base}/notes`,
                { convNotes: [] },
                (convNotes) => ({ convNotes }),
            ),
        drafts: () =>
            part<AIDraft[]>(
                `${base}/ai-drafts?pending=true`,
                { drafts: [] },
                (drafts) => ({ drafts }),
            ),
        handoff: async () => {
            // The conversation names the one that waits.
            const conversation = (await get<Conversation>(base)).data;
            const id = conversation.pending_handoff_id;
            if (!id) return { conversation, pendingHandoff: undefined };
            const found = await part<ConversationHandoff[]>(
                `${base}/handoffs`,
                {},
                (all) => ({ pendingHandoff: all.find((h) => h.id === id) }),
            );
            return { conversation, ...found };
        },
        aiSources: () =>
            part<Schemas['AIAnswerSource'][]>(
                `${base}/ai-sources`,
                { aiSources: [] },
                (aiSources) => ({ aiSources }),
            ),
        activity: () =>
            part<ConversationActivity[]>(
                `${base}/activity?limit=50`,
                { activity: [] },
                (activity, activityCursor) => ({ activity, activityCursor }),
            ),
        runs: () =>
            part<ConversationAutomationRun[]>(
                `${base}/automation-runs`,
                { runs: [] },
                (runs) => ({ runs }),
            ),
        tickets: () =>
            part<Schemas['Ticket'][]>(
                `${base}/tickets`,
                { tickets: null },
                (tickets) => ({ tickets }),
            ),
        orders: () =>
            part<Schemas['CustomerOrders']>(
                `${base}/orders`,
                { orders: null },
                (o) => ({ orders: o.connected ? o.orders : null }),
            ),
        cards: async () =>
            part<Schemas['ContactCard'][]>(
                `${base}/contact-cards?lang=${await getLocale()}`,
                { cards: null },
                (cards) => ({ cards }),
            ),
        sla: () =>
            part<Schemas['SLAStatus']>(`${base}/sla`, { sla: null }, (sla) => ({
                sla,
            })),
        contact: async () =>
            known.contact
                ? part<Contact>(
                      `/contacts/${known.contact}`,
                      {},
                      (contact) => ({
                          contact,
                      }),
                  )
                : {},
        notes: async () =>
            known.contact
                ? part<Note[]>(
                      `/contacts/${known.contact}/notes`,
                      { notes: [] },
                      (notes) => ({ notes }),
                  )
                : {},
        // Only the templates of the account the conversation's number
        // belongs to can be sent from it.
        templates: async () =>
            known.account
                ? part<Template[]>(
                      `/templates?status=APPROVED&account_id=${known.account}`,
                      { templates: [] },
                      (templates) => ({ templates }),
                  )
                : {},
        quickReplies: () =>
            part<QuickReply[]>(
                '/quick-replies',
                { quickReplies: [] },
                (quickReplies) => ({ quickReplies }),
            ),
    };
    try {
        const missed: Part[] = [];
        let retryAfter = 0;
        const got = await Promise.all(
            parts.map(async (p) => {
                try {
                    return await read[p]();
                } catch (err) {
                    if (
                        CORE.includes(p) ||
                        !(err instanceof ApiError && err.status === 429)
                    )
                        throw err;
                    missed.push(p);
                    retryAfter = Math.max(retryAfter, err.retryAfter ?? 0);
                    return {};
                }
            }),
        );
        return Object.assign(
            {},
            ...got,
            missed.length > 0 && { missed: { parts: missed, retryAfter } },
        ) as ThreadPatch;
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
    }
}

/** The selected conversation as the page renders it; null when it is not
 * visible. The activity tab reads its own data when it is opened. */
export async function loadThread(
    id: string,
    perms: string[],
): Promise<ThreadData | null> {
    const skip = partsWithout(perms);
    const core = await loadParts(id, CORE, {});
    const { conversation: c, messages } = core ?? {};
    if (!c || !messages) return null;
    const parts: Part[] = [
        ...DETAILS,
        'templates',
        'quickReplies',
        ...(c.pending_handoff_id ? (['handoff'] as const) : []),
        ...(messages.some((m) => m.ai_usage_id) || c.owner_type === 'ai'
            ? (['aiSources'] as const)
            : []),
    ];
    const rest = await loadParts(
        id,
        parts.filter((p) => !skip.includes(p)),
        { account: c.phone_number.account_id, contact: c.contact.id },
    );
    return {
        events: [],
        templates: [],
        quickReplies: [],
        notes: [],
        convNotes: [],
        drafts: [],
        aiSources: [],
        activity: null,
        runs: null,
        tickets: null,
        orders: null,
        cards: null,
        sla: null,
        ...rest,
        conversation: c,
        messages,
        nextCursor: core?.nextCursor,
        canOpenSources: perms.includes('knowledge.read'),
        canManageTickets: perms.includes('tickets.manage'),
        autoReplySettings: autoReplySettings(perms),
    };
}

/** Where the settings of automatic replies are, for who may open them. */
export const autoReplySettings = (perms: string[]) =>
    perms.includes('settings.read') ? '/settings/auto-replies' : undefined;
