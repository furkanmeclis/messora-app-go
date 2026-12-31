import { wsKey } from './query';

/**
 * Query keys of the app. Every key starts with ['ws', <workspace id>], so
 * workspaces never share cached data and removing a workspace drops all of
 * its data at once. Filters are normalised (sorted, empty values dropped)
 * so the same filter always hits the same cache entry.
 */

export type ConversationFilters = {
    assignee?: 'me' | 'unassigned' | 'all';
    status?: 'open' | 'closed' | 'all';
    unread?: boolean;
    /** Customer service window: only the ones that end within 4 hours. */
    window?: 'closing';
    /** Handed over to a person and not taken yet, longest wait first. */
    ai?: 'waiting_human';
    q?: string;
    tagId?: string;
    /** Departments mode: only this department's conversations. */
    departmentId?: string;
};

export function normalizeFilters<T extends Record<string, unknown>>(
    f: T,
): Partial<T> {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(f).sort()) {
        const v = f[k];
        if (v === undefined || v === null || v === '' || v === false) continue;
        out[k] = typeof v === 'string' ? v.trim() : v;
        if (out[k] === '') delete out[k];
    }
    return out as Partial<T>;
}

export const qk = {
    workspace: (ws: string) => wsKey(ws),
    me: (ws: string) => wsKey(ws, 'me'),
    memberships: (ws: string) => wsKey(ws, 'memberships'),
    users: (ws: string) => wsKey(ws, 'users'),
    tags: (ws: string) => wsKey(ws, 'tags'),
    settings: (ws: string) => wsKey(ws, 'settings'),
    autoReplies: (ws: string) => wsKey(ws, 'settings-auto-replies'),
    region: (ws: string) => wsKey(ws, 'settings-region'),
    conversations: (ws: string, f?: ConversationFilters) =>
        f
            ? wsKey(ws, 'conversations', normalizeFilters(f))
            : wsKey(ws, 'conversations'),
    conversation: (ws: string, id: string) => wsKey(ws, 'conversation', id),
    messages: (ws: string, id: string) =>
        wsKey(ws, 'conversation', id, 'messages'),
    notes: (ws: string, id: string) => wsKey(ws, 'conversation', id, 'notes'),
    events: (ws: string, id: string) => wsKey(ws, 'conversation', id, 'events'),
    contacts: (ws: string, f?: { q?: string; tagId?: string }) =>
        f ? wsKey(ws, 'contacts', normalizeFilters(f)) : wsKey(ws, 'contacts'),
    contactCount: (ws: string, f: { q?: string; tagId?: string }) =>
        wsKey(ws, 'contacts', 'count', normalizeFilters(f)),
    contact: (ws: string, id: string) => wsKey(ws, 'contact', id),
    contactNotes: (ws: string, id: string) => wsKey(ws, 'contact', id, 'notes'),
    contactConversations: (ws: string, id: string) =>
        wsKey(ws, 'contact', id, 'conversations'),
    attributeKeys: (ws: string) => wsKey(ws, 'contact-attribute-keys'),
    tagContacts: (ws: string, tagId: string) =>
        wsKey(ws, 'tag-contacts', tagId),
    templates: (ws: string, accountId: string) =>
        wsKey(ws, 'templates', accountId),
    offers: (ws: string) => wsKey(ws, 'offers'),
    quickReplies: (ws: string) => wsKey(ws, 'quick-replies'),
    notifications: (ws: string) => wsKey(ws, 'notifications'),
    notificationPrefs: (ws: string) => wsKey(ws, 'notification-preferences'),
    search: (ws: string, q: string, types?: string) =>
        types
            ? wsKey(ws, 'search', q.trim(), types)
            : wsKey(ws, 'search', q.trim()),
    devices: (ws: string) => wsKey(ws, 'devices'),
    sessions: (ws: string) => wsKey(ws, 'sessions'),
    recognizedDevices: (ws: string) => wsKey(ws, 'recognized-devices'),
    passkeys: (ws: string) => wsKey(ws, 'passkeys'),
    mobileDevice: (ws: string) => wsKey(ws, 'mobile-device'),
    appearance: (ws: string) => wsKey(ws, 'appearance'),
    departments: (ws: string) => wsKey(ws, 'departments'),
    departmentSettings: (ws: string) => wsKey(ws, 'departments', 'settings'),
    myStatus: (ws: string) => wsKey(ws, 'my-status'),
    tickets: (ws: string, f?: Record<string, unknown>) =>
        f ? wsKey(ws, 'tickets', normalizeFilters(f)) : wsKey(ws, 'tickets'),
    ticket: (ws: string, id: string) => wsKey(ws, 'ticket', id),
    questions: (ws: string, f?: Record<string, unknown>) =>
        f
            ? wsKey(ws, 'questions', normalizeFilters(f))
            : wsKey(ws, 'questions'),
    teamQuestions: (ws: string) => wsKey(ws, 'team-questions'),
    colleagueQuestions: (ws: string) => wsKey(ws, 'colleague-questions'),
    myApprovals: (ws: string) => wsKey(ws, 'approvals', 'mine'),
};
