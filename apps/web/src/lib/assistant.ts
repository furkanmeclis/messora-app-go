/**
 * The in-panel AI assistant's logic (docs/ASSISTANT.md),
 * free of React and Next so it can be unit tested with node:test: reading
 * the run's server-sent events, folding them into the message being
 * streamed, and which links of an answer the
 * panel follows.
 */
import type { Schemas } from '@/lib/types';

export type AssistantMessage = Schemas['AssistantMessage'];
export type AssistantPart = Schemas['AssistantPart'];
export type AssistantThread = Schemas['AssistantThread'];
export type AssistantInfo = Schemas['AssistantInfo'];
export type AssistantExtensionNotice = Schemas['AssistantExtensionNotice'];

export type RunEvent =
    | { event: 'message'; data: AssistantMessage }
    | { event: 'start'; data: { message_id: string } }
    | { event: 'text'; data: { delta: string } }
    | { event: 'tool'; data: AssistantPart }
    | { event: 'part'; data: AssistantPart }
    | { event: 'updated'; data: { message: AssistantMessage } }
    | { event: 'done'; data: { message: AssistantMessage } }
    | { event: 'error'; data: { code: string; message: string } };

/**
 * Splits a chunk of an event stream into complete events; the incomplete
 * tail is returned to be prefixed to the next chunk. Comments (heartbeats)
 * and unknown events are dropped.
 */
export function parseEvents(buffer: string): {
    events: RunEvent[];
    rest: string;
} {
    const events: RunEvent[] = [];
    const blocks = buffer.replace(/\r\n/g, '\n').split('\n\n');
    const rest = blocks.pop() ?? '';
    for (const block of blocks) {
        let name = 'message';
        const data: string[] = [];
        for (const line of block.split('\n')) {
            if (line.startsWith(':')) continue;
            if (line.startsWith('event:')) name = line.slice(6).trim();
            else if (line.startsWith('data:'))
                data.push(line.slice(5).replace(/^ /, ''));
        }
        if (data.length === 0) continue;
        try {
            const parsed = JSON.parse(data.join('\n'));
            if (
                [
                    'message',
                    'updated',
                    'start',
                    'text',
                    'tool',
                    'part',
                    'done',
                    'error',
                ].includes(name)
            ) {
                events.push({ event: name, data: parsed } as RunEvent);
            }
        } catch {
            // A broken event is skipped; the final `done` carries the truth.
        }
    }
    return { events, rest };
}

/** The live state of a thread while a run streams into it. */
export type LiveState = {
    messages: AssistantMessage[];
    /** Id of the assistant message being written (null: none). */
    streaming: string | null;
    error: { code: string; message: string } | null;
};

function placeholder(id: string): AssistantMessage {
    return {
        id,
        role: 'assistant',
        status: 'complete',
        parts: [],
        created_at: new Date().toISOString(),
        error_code: null,
        usage: {
            input_tokens: 0,
            output_tokens: 0,
            credits: 0,
            steps: 0,
            tool_calls: 0,
        },
    };
}

function upsert(
    messages: AssistantMessage[],
    m: AssistantMessage,
): AssistantMessage[] {
    const i = messages.findIndex((x) => x.id === m.id);
    if (i < 0) return [...messages, m];
    const out = messages.slice();
    out[i] = m;
    return out;
}

function edit(
    s: LiveState,
    fn: (m: AssistantMessage) => AssistantMessage,
): LiveState {
    if (!s.streaming) return s;
    const i = s.messages.findIndex((m) => m.id === s.streaming);
    const cur = s.messages[i];
    if (!cur) return s;
    const messages = s.messages.slice();
    messages[i] = fn(cur);
    return { ...s, messages };
}

/** Folds one event of a run into the thread's state. */
export function applyEvent(s: LiveState, ev: RunEvent): LiveState {
    switch (ev.event) {
        case 'message':
            // The stored user message replaces the optimistic one.
            return {
                ...s,
                messages: upsert(
                    s.messages.filter((m) => !m.id.startsWith('local-')),
                    ev.data,
                ),
            };
        case 'start': {
            const id = ev.data.message_id;
            const exists = s.messages.some((m) => m.id === id);
            return {
                ...s,
                streaming: id,
                error: null,
                messages: exists
                    ? s.messages
                    : [...s.messages, placeholder(id)],
            };
        }
        case 'text':
            return edit(s, (m) => {
                const parts = m.parts.slice();
                const last = parts[parts.length - 1];
                if (last?.type === 'text') {
                    parts[parts.length - 1] = {
                        ...last,
                        text: (last.text ?? '') + ev.data.delta,
                    };
                } else {
                    parts.push({ type: 'text', text: ev.data.delta });
                }
                return { ...m, parts };
            });
        case 'updated':
            // What still waited in the previous answer is closed.
            return { ...s, messages: upsert(s.messages, ev.data.message) };
        case 'tool':
        case 'part':
            return edit(s, (m) => {
                const parts = m.parts.slice();
                const i = parts.findIndex(
                    (p) => p.type === ev.data.type && p.id === ev.data.id,
                );
                if (i < 0) parts.push(ev.data);
                else parts[i] = ev.data;
                return { ...m, parts };
            });
        case 'done':
            return {
                ...s,
                streaming: null,
                messages: upsert(s.messages, ev.data.message),
            };
        case 'error':
            return { ...s, error: ev.data };
    }
    return s;
}

/** A tool call that waits for the member's decision. */
export function pendingCalls(m: AssistantMessage | undefined): AssistantPart[] {
    if (!m || m.role !== 'assistant') return [];
    return m.parts.filter((p) => p.type === 'tool' && p.state === 'pending');
}

/**
 * Links of an answer the panel may open: its own pages (relative paths,
 * never protocol-relative), https and mailto. Anything else is dropped
 * (the model's text is untrusted).
 */
export function safeHref(href: string | undefined | null): string | null {
    if (!href) return null;
    const h = href.trim();
    if (h.startsWith('/') && !h.startsWith('//') && !h.startsWith('/\\'))
        return h;
    if (/^https:\/\/[^\s/]+/i.test(h) || /^mailto:[^\s]+$/i.test(h)) return h;
    return null;
}

/** Whether a link stays in the panel (opened without a new tab). */
export function internalHref(href: string): boolean {
    return href.startsWith('/') && !href.startsWith('//');
}

/** Suggested first questions (keys of assistant.suggestions.*). */
export const SUGGESTIONS = [
    'unread',
    'contacts',
    'templates',
    'campaigns',
    'extensions',
    'installedExtensions',
    'aiProfiles',
    'aiProfileHandoff',
    'supportTickets',
    'supportWaiting',
] as const;
export type SuggestionKey = (typeof SUGGESTIONS)[number];

/** The categories a suggestion needs among the member's tools. */
export const SUGGESTION_CATEGORY: Record<SuggestionKey, string> = {
    unread: 'inbox',
    contacts: 'contacts',
    templates: 'templates',
    campaigns: 'campaigns',
    extensions: 'market',
    installedExtensions: 'market',
    aiProfiles: 'ai_profiles',
    aiProfileHandoff: 'ai_profiles',
    supportTickets: 'support',
    supportWaiting: 'support',
};

/** The suggestions the member's tools can answer; short: one per category. */
export function suggestionsFor(
    tools: readonly { category: string }[],
    short = false,
): SuggestionKey[] {
    const cats = new Set(tools.map((t) => t.category));
    return SUGGESTIONS.filter((k) => {
        const c = SUGGESTION_CATEGORY[k];
        const shown = cats.has(c);
        if (short) cats.delete(c);
        return shown;
    });
}

/** The thread's title, or a fallback for a new one. */
export function threadTitle(t: { title: string }, fallback: string): string {
    return t.title.trim() || fallback;
}
