import type { Schemas } from '@/api/client';

/**
 * The AI assistant's logic, free of React so it can be unit tested: reading
 * the run's server-sent events, folding them into the message being
 * streamed. Mirrors the panel's
 * apps/web/src/lib/assistant.ts.
 */

export type AssistantMessage = Schemas['AssistantMessage'];
export type AssistantPart = Schemas['AssistantPart'];
export type AssistantThread = Schemas['AssistantThread'];
export type AssistantInfo = Schemas['AssistantInfo'];
export type AssistantFile = Schemas['AssistantFile'];

export type RunEvent =
    | { event: 'message'; data: AssistantMessage }
    | { event: 'start'; data: { message_id: string } }
    | { event: 'text'; data: { delta: string } }
    | { event: 'tool'; data: AssistantPart }
    | { event: 'part'; data: AssistantPart }
    | { event: 'updated'; data: { message: AssistantMessage } }
    | { event: 'done'; data: { message: AssistantMessage } }
    | { event: 'error'; data: { code: string; message: string } };

const EVENTS = new Set([
    'message',
    'updated',
    'start',
    'text',
    'tool',
    'part',
    'done',
    'error',
]);

/**
 * Splits a chunk of an event stream into complete events; the incomplete
 * tail is returned to be prefixed to the next chunk. Comments (heartbeats),
 * unknown events and broken JSON are dropped. Data spread over several
 * `data:` lines is joined with newlines.
 */
export function parseEvents(buffer: string): {
    events: RunEvent[];
    rest: string;
} {
    const events: RunEvent[] = [];
    const blocks = buffer.replace(/\r\n?/g, '\n').split('\n\n');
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
        if (data.length === 0 || !EVENTS.has(name)) continue;
        try {
            events.push({
                event: name,
                data: JSON.parse(data.join('\n')),
            } as RunEvent);
        } catch {
            // A broken event is skipped; the final `done` carries the truth.
        }
    }
    return { events, rest };
}

/**
 * A streaming UTF-8 decoder: keeps a multi-byte character split over two
 * chunks for the next one. Uses TextDecoder where the runtime has it.
 */
export function createUtf8Decoder(): (chunk: Uint8Array) => string {
    const TD = (
        globalThis as {
            TextDecoder?: new () => {
                decode: (b: Uint8Array, o?: { stream: boolean }) => string;
            };
        }
    ).TextDecoder;
    if (TD) {
        const d = new TD();
        return (chunk) => d.decode(chunk, { stream: true });
    }
    let pending: number[] = [];
    return (chunk) => {
        const bytes = pending.concat(Array.from(chunk));
        pending = [];
        let out = '';
        let i = 0;
        while (i < bytes.length) {
            const b = bytes[i]!;
            const len = b < 0x80 ? 1 : b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : 2;
            if (i + len > bytes.length) {
                pending = bytes.slice(i);
                break;
            }
            let cp =
                len === 1
                    ? b
                    : b & (len === 2 ? 0x1f : len === 3 ? 0x0f : 0x07);
            for (let k = 1; k < len; k++)
                cp = (cp << 6) | (bytes[i + k]! & 0x3f);
            out += String.fromCodePoint(cp);
            i += len;
        }
        return out;
    };
}

/** The live state of a thread while a run streams into it. */
export type LiveState = {
    messages: AssistantMessage[];
    /** Id of the assistant message being written (null: none). */
    streaming: string | null;
    error: { code: string; message: string } | null;
};

export const emptyLive: LiveState = {
    messages: [],
    streaming: null,
    error: null,
};

const noUsage = {
    input_tokens: 0,
    output_tokens: 0,
    credits: 0,
    steps: 0,
    tool_calls: 0,
};

export function localUserMessage(
    text: string,
    files: AssistantFile[] = [],
): AssistantMessage {
    return {
        id: `local-${Date.now()}`,
        role: 'user',
        status: 'complete',
        parts: [
            ...files.map((file) => ({
                type: 'file' as const,
                id: file.id,
                file,
            })),
            ...(text ? [{ type: 'text' as const, text }] : []),
        ],
        created_at: new Date().toISOString(),
        error_code: null,
        usage: noUsage,
    };
}

function placeholder(id: string): AssistantMessage {
    return {
        id,
        role: 'assistant',
        status: 'complete',
        parts: [],
        created_at: new Date().toISOString(),
        error_code: null,
        usage: noUsage,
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
                if (last?.type === 'text')
                    parts[parts.length - 1] = {
                        ...last,
                        text: (last.text ?? '') + ev.data.delta,
                    };
                else parts.push({ type: 'text', text: ev.data.delta });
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

/** The plain text of a message (for copying and announcements). */
export function messageText(m: AssistantMessage): string {
    return m.parts
        .filter((p) => p.type === 'text')
        .map((p) => p.text ?? '')
        .join('\n')
        .trim();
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

const SUGGESTION_CATEGORY: Record<SuggestionKey, string> = {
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

/** The suggestions the member's tools can answer. */
export function suggestionsFor(
    tools: readonly { category: string }[],
): SuggestionKey[] {
    const cats = new Set(tools.map((t) => t.category));
    return SUGGESTIONS.filter((k) => cats.has(SUGGESTION_CATEGORY[k]));
}

/** The six a new chat shows: one of each topic first. */
const FIRST: readonly SuggestionKey[] = [
    'unread',
    'campaigns',
    'contacts',
    'templates',
    'supportTickets',
    'aiProfiles',
];
export const firstSix = (keys: readonly SuggestionKey[]): SuggestionKey[] =>
    [
        ...FIRST.filter((k) => keys.includes(k)),
        ...keys.filter((k) => !FIRST.includes(k)),
    ].slice(0, 6);

/** Error codes the screen explains in its own words. */
export const KNOWN_ERRORS = new Set([
    'AI_CREDITS_EXHAUSTED',
    'AI_BUDGET_EXCEEDED',
    'AI_BUSY',
    'AI_REFUSED',
    'AI_DISABLED',
    'ASSISTANT_BUSY',
    'ASSISTANT_RATE_LIMITED',
    'ASSISTANT_NOT_CONFIGURED',
    'ASSISTANT_QUESTION_CLOSED',
    'ASSISTANT_FILE_READING',
    'network',
]);

/** Why a file was not read or made, as assistant.files.problems.*. */
export const FILE_PROBLEMS = [
    'type',
    'broken',
    'password',
    'empty',
    'too_big',
    'no_rows',
    'forbidden',
    'lost',
    'internal',
] as const;

export const fileProblem = (code: string | undefined) =>
    FILE_PROBLEMS.find((p) => p === code) ?? 'internal';

/** Whether the API is still at work on a file. */
export const fileWorking = (f: Pick<AssistantFile, 'status'>) =>
    f.status === 'reading' || f.status === 'preparing';

export type FileKind = 'image' | 'pdf' | 'sheet' | 'doc' | 'text';

export function fileKind(mime: string, name = ''): FileKind {
    const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
    if (mime.startsWith('image/')) return 'image';
    if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
    if (/spreadsheetml|csv/.test(mime) || ext === 'xlsx' || ext === 'csv')
        return 'sheet';
    if (/wordprocessingml/.test(mime) || ext === 'docx') return 'doc';
    return 'text';
}
