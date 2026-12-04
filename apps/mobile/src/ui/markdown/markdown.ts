/**
 * The app's Markdown toolkit (support messages, AI instructions,
 * the assistant's answers): the toolbar's
 * transforms (pure: text + selection in, text + selection out) and a parser
 * for the subset the app renders (headings, paragraphs, lists, quotes,
 * tables, rules, fenced code, bold, italic, strikethrough, inline code and
 * links).
 */

export type Selection = { start: number; end: number };
export type Edit = { text: string; selection: Selection };

export type Format =
    | 'heading'
    | 'bold'
    | 'italic'
    | 'code'
    | 'link'
    | 'bullet'
    | 'numbered'
    | 'quote';

function clampSel(text: string, sel: Selection): Selection {
    const start = Math.max(0, Math.min(sel.start, text.length));
    const end = Math.max(start, Math.min(sel.end, text.length));
    return { start, end };
}

function wrap(
    text: string,
    sel: Selection,
    before: string,
    after = before,
): Edit {
    const { start, end } = sel;
    const inner = text.slice(start, end);
    // Already wrapped: unwrap.
    if (
        text.slice(start - before.length, start) === before &&
        text.slice(end, end + after.length) === after &&
        inner.length > 0
    ) {
        return {
            text:
                text.slice(0, start - before.length) +
                inner +
                text.slice(end + after.length),
            selection: {
                start: start - before.length,
                end: end - before.length,
            },
        };
    }
    return {
        text: text.slice(0, start) + before + inner + after + text.slice(end),
        selection: {
            start: start + before.length,
            end: end + before.length,
        },
    };
}

/** The [start, end) of the whole lines the selection touches. */
function lineRange(text: string, sel: Selection): Selection {
    const start = text.lastIndexOf('\n', sel.start - 1) + 1;
    let end = text.indexOf('\n', sel.end > sel.start ? sel.end - 1 : sel.end);
    if (end === -1) end = text.length;
    return { start, end };
}

const BULLET = /^- /;
const NUMBERED = /^\d+\. /;
const QUOTE = /^> /;
const HEADING = /^#{1,3} /;

function prefixLines(
    text: string,
    sel: Selection,
    kind: 'heading' | 'bullet' | 'numbered' | 'quote',
): Edit {
    const range = lineRange(text, sel);
    const lines = text.slice(range.start, range.end).split('\n');
    const re = {
        heading: HEADING,
        bullet: BULLET,
        numbered: NUMBERED,
        quote: QUOTE,
    }[kind];
    const all = lines.every((l) => re.test(l));
    const next = lines.map((l, i) => {
        if (all) return l.replace(re, '');
        const bare = l
            .replace(BULLET, '')
            .replace(NUMBERED, '')
            .replace(QUOTE, '')
            .replace(HEADING, '');
        const prefix = {
            heading: '## ',
            bullet: '- ',
            numbered: `${i + 1}. `,
            quote: '> ',
        }[kind];
        return prefix + bare;
    });
    const block = next.join('\n');
    const out = text.slice(0, range.start) + block + text.slice(range.end);
    const end = range.start + block.length;
    return {
        text: out,
        selection:
            sel.start === sel.end
                ? { start: end, end }
                : { start: range.start, end },
    };
}

/** Applies a toolbar button to the text at the selection. */
export function applyFormat(
    text: string,
    selection: Selection,
    format: Format,
): Edit {
    const sel = clampSel(text, selection);
    switch (format) {
        case 'bold':
            return wrap(text, sel, '**');
        case 'italic':
            return wrap(text, sel, '_');
        case 'code': {
            const inner = text.slice(sel.start, sel.end);
            if (inner.includes('\n')) return wrap(text, sel, '```\n', '\n```');
            return wrap(text, sel, '`');
        }
        case 'link': {
            const label = text.slice(sel.start, sel.end);
            const url = 'https://';
            const inserted = `[${label}](${url})`;
            const urlStart = sel.start + label.length + 3;
            return {
                text: text.slice(0, sel.start) + inserted + text.slice(sel.end),
                // Label given: select the URL to type over. Else the label.
                selection: label
                    ? { start: urlStart, end: urlStart + url.length }
                    : { start: sel.start + 1, end: sel.start + 1 },
            };
        }
        case 'heading':
        case 'bullet':
        case 'numbered':
        case 'quote':
            return prefixLines(text, sel, format);
    }
}

const ITEM = /^(\s*)(?:([-*+])|(\d+)([.)]))(\s+)(.*)$/;

/**
 * What Enter does in a list: the next line starts with the next marker, and
 * an item left empty ends the list. Null when the change was something
 * else (pasting, deleting, Enter outside a list).
 */
export function continueList(before: string, after: string): Edit | null {
    if (after.length !== before.length + 1) return null;
    let at = 0;
    while (at < before.length && before[at] === after[at]) at++;
    if (after[at] !== '\n') return null;
    if (before.slice(at) !== after.slice(at + 1)) return null;
    // At the end of a line inside the text the new break looks as if it came
    // after the old one: go back to the end of that line.
    const single = before[at - 1] === '\n' && before[at - 2] !== '\n';
    if (single && at < before.length) at--;
    const start = before.lastIndexOf('\n', at - 1) + 1;
    const line = before.slice(start, at);
    const m = ITEM.exec(line);
    if (!m) return null;
    if (!m[6]) {
        // An empty item: take its marker away instead of adding a line.
        const text = before.slice(0, start) + before.slice(at);
        return { text, selection: { start, end: start } };
    }
    const marker = m[2] ?? `${Number(m[3]) + 1}${m[4]}`;
    const insert = `\n${m[1]}${marker}${m[5]}`;
    const end = at + insert.length;
    return {
        text: before.slice(0, at) + insert + before.slice(at),
        selection: { start: end, end },
    };
}

// ── Parser ──────────────────────────────────────────────────────────────

export type Inline =
    | { type: 'text'; text: string }
    | { type: 'bold'; children: Inline[] }
    | { type: 'italic'; children: Inline[] }
    | { type: 'strike'; children: Inline[] }
    | { type: 'code'; text: string }
    | { type: 'link'; href: string; children: Inline[] };

export type Block =
    | { type: 'heading'; level: 1 | 2 | 3; inlines: Inline[] }
    | { type: 'paragraph'; inlines: Inline[] }
    | {
          type: 'list';
          ordered: boolean;
          items: Inline[][];
          /** Per item: how far it is set in, and its number when ordered. */
          marks: { depth: number; number: number }[];
      }
    | { type: 'quote'; inlines: Inline[] }
    | { type: 'code'; text: string }
    /** The first row is the header. */
    | { type: 'table'; rows: Inline[][][] }
    | { type: 'rule' };

/** Only web and mail links are opened. */
export function safeHref(href: string): string | null {
    const h = href.trim();
    return /^(https?:\/\/|mailto:)/i.test(h) ? h : null;
}

// Underscores inside a word are part of it (order_update_tr), and a lone
// asterisk between spaces is one (2 * 3).
const INLINE =
    /(`[^`\n]+`)|(\*\*(?=\S)[^\n]+?\*\*|(?<!\w)__[^_\n]+?__(?!\w))|(\*(?=[^\s*])[^*\n]+?\*|(?<!\w)_[^_\n]+?_(?!\w))|(\[[^\]\n]*\]\([^)\s]+\))|(~~[^~\n]+?~~)/;

const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

const tableCells = (line: string): Inline[][] =>
    line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => parseInline(c.trim()));

export function parseInline(src: string): Inline[] {
    const out: Inline[] = [];
    let rest = src;
    while (rest) {
        const m = INLINE.exec(rest);
        if (!m) {
            out.push({ type: 'text', text: rest });
            break;
        }
        if (m.index > 0)
            out.push({ type: 'text', text: rest.slice(0, m.index) });
        const tok = m[0];
        if (m[1]) out.push({ type: 'code', text: tok.slice(1, -1) });
        else if (m[2])
            out.push({ type: 'bold', children: parseInline(tok.slice(2, -2)) });
        else if (m[3])
            out.push({
                type: 'italic',
                children: parseInline(tok.slice(1, -1)),
            });
        else if (m[5])
            out.push({
                type: 'strike',
                children: parseInline(tok.slice(2, -2)),
            });
        else {
            const close = tok.indexOf('](');
            const label = tok.slice(1, close);
            const href = tok.slice(close + 2, -1);
            const safe = safeHref(href);
            const children = parseInline(label || href);
            out.push(
                safe
                    ? { type: 'link', href: safe, children }
                    : { type: 'text', text: label || href },
            );
        }
        rest = rest.slice(m.index + tok.length);
    }
    // Merge neighbouring text runs.
    return out.reduce<Inline[]>((acc, n) => {
        const last = acc[acc.length - 1];
        if (n.type === 'text' && last?.type === 'text') last.text += n.text;
        else acc.push(n);
        return acc;
    }, []);
}

export function parseMarkdown(src: string): Block[] {
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    const blocks: Block[] = [];
    let para: string[] = [];
    const flush = () => {
        if (para.length)
            blocks.push({
                type: 'paragraph',
                inlines: parseInline(para.join('\n')),
            });
        para = [];
    };
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        if (/^\s*```/.test(line)) {
            flush();
            const body: string[] = [];
            i++;
            while (i < lines.length && !/^\s*```/.test(lines[i]!))
                body.push(lines[i++]!);
            blocks.push({ type: 'code', text: body.join('\n') });
            continue;
        }
        const h = /^(#{1,6})\s+(.*)$/.exec(line);
        if (h) {
            flush();
            blocks.push({
                type: 'heading',
                level: Math.min(h[1]!.length, 3) as 1 | 2 | 3,
                inlines: parseInline(h[2]!.trim()),
            });
            continue;
        }
        if (line.includes('|') && TABLE_RULE.test(lines[i + 1] ?? '')) {
            flush();
            const rows = [tableCells(line)];
            i += 2;
            while (i < lines.length && lines[i]!.includes('|'))
                rows.push(tableCells(lines[i++]!));
            i--;
            blocks.push({ type: 'table', rows });
            continue;
        }
        if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
            flush();
            blocks.push({ type: 'rule' });
            continue;
        }
        const li = /^(\s*)(?:[-*+•]|(\d+)[.)])\s+(.*)$/.exec(line);
        if (li) {
            flush();
            const ordered = li[2] !== undefined;
            const item = parseInline(li[3]!);
            const mark = {
                depth: Math.min(
                    3,
                    Math.floor(li[1]!.replace(/\t/g, '    ').length / 2),
                ),
                number: Number(li[2] ?? 0),
            };
            const last = blocks[blocks.length - 1];
            if (last?.type === 'list' && last.ordered === ordered) {
                // "1. 1. 1." counts up, as Markdown does.
                const before = last.marks[last.marks.length - 1]!;
                if (ordered && before.depth === mark.depth)
                    mark.number = Math.max(mark.number, before.number + 1);
                last.items.push(item);
                last.marks.push(mark);
            } else
                blocks.push({
                    type: 'list',
                    ordered,
                    items: [item],
                    marks: [mark],
                });
            continue;
        }
        const q = /^>\s?(.*)$/.exec(line);
        if (q) {
            flush();
            const last = blocks[blocks.length - 1];
            const inl = parseInline(q[1]!);
            if (last?.type === 'quote')
                last.inlines.push({ type: 'text', text: '\n' }, ...inl);
            else blocks.push({ type: 'quote', inlines: inl });
            continue;
        }
        if (!line.trim()) {
            flush();
            continue;
        }
        para.push(line);
    }
    flush();
    return blocks;
}

/** Plain text of Markdown (list previews, accessibility). */
export function plainText(src: string): string {
    const text = (ins: Inline[]): string =>
        ins.map((n) => ('children' in n ? text(n.children) : n.text)).join('');
    return parseMarkdown(src)
        .map((b) =>
            b.type === 'code'
                ? b.text
                : b.type === 'list'
                  ? b.items.map(text).join(', ')
                  : b.type === 'table'
                    ? b.rows.map((r) => r.map(text).join(', ')).join('; ')
                    : b.type === 'rule'
                      ? ''
                      : text(b.inlines),
        )
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
}
