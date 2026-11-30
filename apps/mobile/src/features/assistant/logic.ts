import type { Schemas } from '@/api/client';

/**
 * The AI assistant's logic, free of React so it can be unit tested: reading
 * the run's server-sent events, folding them into the message being
 * streamed, and the tool cards' summaries. Mirrors the panel's
 * apps/web/src/lib/assistant.ts.
 */

export type AssistantMessage = Schemas['AssistantMessage'];
export type AssistantPart = Schemas['AssistantPart'];
export type AssistantThread = Schemas['AssistantThread'];
export type AssistantInfo = Schemas['AssistantInfo'];

export type RunEvent =
    | { event: 'message'; data: AssistantMessage }
    | { event: 'start'; data: { message_id: string } }
    | { event: 'text'; data: { delta: string } }
    | { event: 'tool'; data: AssistantPart }
    | { event: 'done'; data: { message: AssistantMessage } }
    | { event: 'error'; data: { code: string; message: string } };

const EVENTS = new Set(['message', 'start', 'text', 'tool', 'done', 'error']);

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

export function localUserMessage(text: string): AssistantMessage {
    return {
        id: `local-${Date.now()}`,
        role: 'user',
        status: 'complete',
        parts: [{ type: 'text', text }],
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
        case 'tool':
            return edit(s, (m) => {
                const parts = m.parts.slice();
                const i = parts.findIndex(
                    (p) => p.type === 'tool' && p.id === ev.data.id,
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

/** The arguments of a call as a short line ("q: Ayşe · limit: 5"). */
export function argsSummary(
    args: Record<string, unknown> | undefined,
    max = 120,
): string {
    if (!args) return '';
    const parts: string[] = [];
    for (const [k, v] of Object.entries(args)) {
        if (v === null || v === undefined || k === 'idempotency_key') continue;
        let s: string;
        if (typeof v === 'string') s = v;
        else if (Array.isArray(v)) s = `[${v.length}]`;
        else if (typeof v === 'object') s = '{…}';
        else s = String(v);
        parts.push(`${k}: ${s}`);
    }
    const out = parts.join(' · ');
    return out.length > max ? out.slice(0, max - 1) + '…' : out;
}

/** A short description of a tool's result: item count, ok, or the error. */
export function resultSummary(part: AssistantPart): {
    kind: 'ok' | 'error' | 'none';
    count?: number;
    message?: string;
} {
    const r = part.result as
        | {
              data?: unknown;
              total?: number;
              error?: { code?: string; message?: string };
          }
        | string
        | null
        | undefined;
    if (r === undefined || r === null) return { kind: 'none' };
    if (typeof r === 'string') return { kind: 'ok' };
    if (r.error)
        return {
            kind: 'error',
            message: r.error.message ?? r.error.code ?? '',
        };
    if (Array.isArray(r.data))
        return {
            kind: 'ok',
            count: typeof r.total === 'number' ? r.total : r.data.length,
        };
    return { kind: 'ok' };
}

/** Suggested first questions (keys of assistant.suggestions.*). */
export const SUGGESTIONS = [
    'unread',
    'contacts',
    'templates',
    'campaigns',
] as const;
export type SuggestionKey = (typeof SUGGESTIONS)[number];

const SUGGESTION_CATEGORY: Record<SuggestionKey, string> = {
    unread: 'inbox',
    contacts: 'contacts',
    templates: 'templates',
    campaigns: 'campaigns',
};

/** The suggestions the member's tools can answer. */
export function suggestionsFor(
    tools: readonly { category: string }[],
): SuggestionKey[] {
    const cats = new Set(tools.map((t) => t.category));
    return SUGGESTIONS.filter((k) => cats.has(SUGGESTION_CATEGORY[k]));
}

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
    'network',
]);

/** Links an answer may open: https and mailto only (the text is untrusted). */
export function safeExternalHref(href: string | undefined): string | null {
    if (!href) return null;
    const h = href.trim();
    if (/^https:\/\/[^\s/]+/i.test(h) || /^mailto:[^\s]+$/i.test(h)) return h;
    return null;
}

// ── A small Markdown subset for answers ────────────────────────────────

export type Inline =
    | { kind: 'text'; text: string }
    | { kind: 'bold'; text: string }
    | { kind: 'italic'; text: string }
    | { kind: 'code'; text: string }
    | { kind: 'link'; text: string; href: string };

export type Block =
    | { kind: 'paragraph'; inline: Inline[] }
    | { kind: 'heading'; inline: Inline[] }
    | { kind: 'list'; ordered: boolean; items: Inline[][] }
    | { kind: 'code'; text: string }
    | { kind: 'table'; rows: Inline[][][] };

/** **bold**, *italic*, `code` and [links](https://…). */
export function parseInline(src: string): Inline[] {
    const out: Inline[] = [];
    const re =
        /(\*\*([^*]+)\*\*|__([^_]+)__|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*\s][^*]*)\*)/g;
    let last = 0;
    for (const m of src.matchAll(re)) {
        const i = m.index ?? 0;
        if (i > last) out.push({ kind: 'text', text: src.slice(last, i) });
        if (m[2] ?? m[3]) out.push({ kind: 'bold', text: (m[2] ?? m[3])! });
        else if (m[4]) out.push({ kind: 'code', text: m[4] });
        else if (m[5] && m[6]) {
            const href = safeExternalHref(m[6]);
            out.push(
                href
                    ? { kind: 'link', text: m[5], href }
                    : { kind: 'text', text: m[5] },
            );
        } else if (m[7]) out.push({ kind: 'italic', text: m[7] });
        last = i + m[0].length;
    }
    if (last < src.length) out.push({ kind: 'text', text: src.slice(last) });
    return out;
}

const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function cells(line: string): string[] {
    return line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
}

/** Paragraphs, headings, lists, fenced code and simple tables. */
export function parseMarkdown(src: string): Block[] {
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    const blocks: Block[] = [];
    let para: string[] = [];
    const flush = () => {
        if (para.length)
            blocks.push({
                kind: 'paragraph',
                inline: parseInline(para.join(' ')),
            });
        para = [];
    };
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        if (/^\s*```/.test(line)) {
            flush();
            const code: string[] = [];
            i++;
            while (i < lines.length && !/^\s*```/.test(lines[i]!))
                code.push(lines[i++]!);
            blocks.push({ kind: 'code', text: code.join('\n') });
            continue;
        }
        if (!line.trim()) {
            flush();
            continue;
        }
        const h = /^#{1,6}\s+(.*)$/.exec(line);
        if (h) {
            flush();
            blocks.push({ kind: 'heading', inline: parseInline(h[1]!) });
            continue;
        }
        if (line.includes('|') && TABLE_SEP.test(lines[i + 1] ?? '')) {
            flush();
            const rows = [cells(line)];
            i += 2;
            while (i < lines.length && lines[i]!.includes('|'))
                rows.push(cells(lines[i++]!));
            i--;
            blocks.push({
                kind: 'table',
                rows: rows.map((r) => r.map(parseInline)),
            });
            continue;
        }
        const li = /^\s*([-*•]|\d+[.)])\s+(.*)$/.exec(line);
        if (li) {
            flush();
            const ordered = /\d/.test(li[1]!);
            const prev = blocks[blocks.length - 1];
            const item = parseInline(li[2]!);
            if (prev?.kind === 'list' && prev.ordered === ordered)
                prev.items.push(item);
            else blocks.push({ kind: 'list', ordered, items: [item] });
            continue;
        }
        para.push(line.trim());
    }
    flush();
    return blocks;
}
