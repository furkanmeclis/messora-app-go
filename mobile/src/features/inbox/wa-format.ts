/**
 * WhatsApp's inline formatting, parsed into a small tree so the template
 * preview and the inbox render it the same way: *bold*, _italic_,
 * ~strike~, ```monospace```, `inline code` and bare https links. Markers
 * only count at word boundaries with no space just inside them
 * ("snake_case_name" and "2 * 3 * 4" stay plain), like WhatsApp itself.
 * Line breaks stay in the text (render with white-space: pre-wrap).
 */

export type WaNode =
    | { kind: 'text'; text: string }
    | { kind: 'bold' | 'italic' | 'strike'; children: WaNode[] }
    | { kind: 'mono' | 'code'; text: string }
    | { kind: 'link'; href: string; text: string };

const L = '[\\p{L}\\p{N}]';
const TOKEN = new RegExp(
    [
        '```([\\s\\S]+?)```',
        '`([^`\\n]+)`',
        `(?<!${L})\\*(?=\\S)([^*\\n]*?\\S)\\*(?!${L})`,
        `(?<!${L})_(?=\\S)([^_\\n]*?\\S)_(?!${L})`,
        `(?<!${L})~(?=\\S)([^~\\n]*?\\S)~(?!${L})`,
        // A link ends before trailing punctuation.
        '(https?:\\/\\/[^\\s<>"\']*[^\\s<>"\'.,;:!?)\\]])',
    ].join('|'),
    'gu',
);

export function parseWhatsApp(text: string): WaNode[] {
    const out: WaNode[] = [];
    let last = 0;
    for (const m of text.matchAll(TOKEN)) {
        const at = m.index!;
        if (at > last) out.push({ kind: 'text', text: text.slice(last, at) });
        if (m[1] !== undefined) out.push({ kind: 'mono', text: m[1] });
        else if (m[2] !== undefined) out.push({ kind: 'code', text: m[2] });
        else if (m[3] !== undefined)
            out.push({ kind: 'bold', children: parseWhatsApp(m[3]) });
        else if (m[4] !== undefined)
            out.push({ kind: 'italic', children: parseWhatsApp(m[4]) });
        else if (m[5] !== undefined)
            out.push({ kind: 'strike', children: parseWhatsApp(m[5]) });
        else out.push({ kind: 'link', href: m[6]!, text: m[6]! });
        last = at + m[0].length;
    }
    if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
    return out;
}

/** The text without formatting markers (summaries, accessible labels). */
export function plainWhatsApp(text: string): string {
    const flat = (ns: WaNode[]): string =>
        ns.map((n) => ('children' in n ? flat(n.children) : n.text)).join('');
    return flat(parseWhatsApp(text));
}

/** Only web links open from the panel. */
export function safeHref(url: string | undefined): string | undefined {
    if (!url) return undefined;
    try {
        const u = new URL(url);
        return u.protocol === 'https:' || u.protocol === 'http:'
            ? u.toString()
            : undefined;
    } catch {
        return undefined;
    }
}
