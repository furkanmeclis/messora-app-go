/**
 * A safe subset of Markdown (CommonMark + GFM pieces the rich-text editor
 * writes), parsed into a small tree that the panel renders as React
 * elements, never as HTML. Raw HTML stays text, links are http(s)/mailto
 * only and images (https only) appear only when the caller allows them.
 * Pure functions; the unit tests run them under node --test.
 */

export type Inline =
    | { t: 'text'; v: string }
    | { t: 'strong'; c: Inline[] }
    | { t: 'em'; c: Inline[] }
    | { t: 'del'; c: Inline[] }
    | { t: 'code'; v: string }
    | { t: 'link'; href: string; c: Inline[] }
    | { t: 'img'; src: string; alt: string }
    | { t: 'br' };

export type ListItem = {
    c: Inline[];
    /** A task list item: checked or not; undefined for a plain item. */
    checked?: boolean;
    /** Nested blocks (sub-lists, further paragraphs). */
    sub?: Block[];
};

export type Align = 'left' | 'center' | 'right' | null;

export type Block =
    | { t: 'p'; c: Inline[] }
    | { t: 'h'; level: 1 | 2 | 3; c: Inline[] }
    | { t: 'ul' | 'ol'; items: ListItem[]; start?: number }
    | { t: 'quote'; c: Block[] }
    | { t: 'pre'; v: string }
    | { t: 'hr' }
    | { t: 'table'; align: Align[]; head: Inline[][]; rows: Inline[][][] };

export type MarkdownOptions = {
    /** Render `![alt](https://…)` as an image (else as a link to it). */
    images?: boolean;
};

/** Only http(s) and mailto links; anything else stays text. */
export function safeHref(href: string): string | null {
    const h = href.trim();
    if (/^https?:\/\/[^\s]/i.test(h) || /^mailto:[^\s]/i.test(h)) return h;
    return null;
}

/** Only https images. */
export function safeImageSrc(src: string): string | null {
    const s = src.trim();
    return /^https:\/\/[^\s]/i.test(s) ? s : null;
}

const PUNCT = /[!-/:-@[-`{-~]/;

/** Removes backslash escapes (`\*` → `*`). */
function unescape(s: string): string {
    return s.replace(/\\([!-/:-@[-`{-~])/g, '$1');
}

const NAMED: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
};

/** A character reference (`&#x20;`, `&#42;`, `&amp;`) as text, or null. */
function entity(s: string): [string, number] | null {
    const m =
        /^&(?:#[xX]([0-9a-fA-F]{1,6})|#([0-9]{1,7})|([a-zA-Z]{2,6}));/.exec(s);
    if (!m) return null;
    if (m[3]) {
        const v = NAMED[m[3]];
        return v === undefined ? null : [v, m[0].length];
    }
    const cp = m[1] ? parseInt(m[1], 16) : parseInt(m[2]!, 10);
    const ok = cp > 0 && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff);
    return [ok ? String.fromCodePoint(cp) : '�', m[0].length];
}

const isWord = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch);

/** The link text, `[...]` with escapes and balanced brackets, at s[0]. */
function bracketed(s: string): [string, number] | null {
    if (s[0] !== '[') return null;
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '\\') {
            i++;
            continue;
        }
        if (ch === '[') depth++;
        else if (ch === ']') {
            depth--;
            if (depth === 0) return [s.slice(1, i), i + 1];
        } else if (ch === '\n' && s[i + 1] === '\n') return null;
    }
    return null;
}

/** A link destination `(url)` or `(<url>)`, with an optional title, at s[0]. */
function destination(s: string): [string, number] | null {
    const m =
        /^\(\s*<([^<>\n]*)>(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/.exec(s) ??
        /^\(\s*((?:\\.|[^\s()\\]|\((?:\\.|[^\s()\\])*\))*)(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/.exec(
            s,
        );
    if (!m) return null;
    return [unescape(m[1]!), m[0].length];
}

/** Text of inline nodes, for image alt text. */
function plain(nodes: Inline[]): string {
    return nodes
        .map((n) =>
            n.t === 'text' || n.t === 'code'
                ? n.v
                : n.t === 'br'
                  ? ' '
                  : n.t === 'img'
                    ? n.alt
                    : plain(n.c),
        )
        .join('');
}

/**
 * Parses the inline part of Markdown: **bold**, *italic*, ~~strike~~,
 * `code`, [links](https://…), autolinks, escapes and line breaks.
 */
export function parseInline(s: string, opts: MarkdownOptions = {}): Inline[] {
    const out: Inline[] = [];
    let text = '';
    const flush = () => {
        if (text) out.push({ t: 'text', v: text });
        text = '';
    };
    let i = 0;
    while (i < s.length) {
        const rest = s.slice(i);
        const ch = rest[0]!;
        const prev = i > 0 ? s[i - 1] : undefined;
        let m: RegExpExecArray | null;
        let used = 0;
        const ent = ch === '&' ? entity(rest) : null;
        if (ch === '\\' && rest[1] === '\n') {
            flush();
            out.push({ t: 'br' });
            used = 2;
        } else if (ch === '\\' && rest[1] && PUNCT.test(rest[1])) {
            text += rest[1];
            used = 2;
        } else if (ent) {
            text += ent[0];
            used = ent[1];
        } else if ((m = /^(`+)(?!`)([\s\S]*?[^`])\1(?!`)/.exec(rest))) {
            flush();
            let v = m[2]!.replace(/\n/g, ' ');
            if (/^ .* $/.test(v) && v.trim()) v = v.slice(1, -1);
            out.push({ t: 'code', v });
            used = m[0].length;
        } else if (
            (m = /^\*\*((?:\\.|[^*\\]|\*(?!\*))+?)\*\*/.exec(rest)) ||
            (!isWord(prev) &&
                (m = /^__((?:\\.|[^_\\]|_(?!_))+?)__(?![\p{L}\p{N}])/u.exec(
                    rest,
                )))
        ) {
            flush();
            out.push({ t: 'strong', c: parseInline(m[1]!, opts) });
            used = m[0].length;
        } else if (
            (m =
                /^\*((?:\\.|[^*\\\s])(?:\\.|[^*\\]|\*\*[^*]+\*\*)*?)\*(?!\*)/.exec(
                    rest,
                )) ||
            (!isWord(prev) &&
                (m =
                    /^_((?:\\.|[^_\\\s])(?:\\.|[^_\\])*?)_(?![\p{L}\p{N}])/u.exec(
                        rest,
                    )))
        ) {
            flush();
            out.push({ t: 'em', c: parseInline(m[1]!, opts) });
            used = m[0].length;
        } else if ((m = /^~~((?:\\.|[^~\\]|~(?!~))+?)~~/.exec(rest))) {
            flush();
            out.push({ t: 'del', c: parseInline(m[1]!, opts) });
            used = m[0].length;
        } else if (ch === '!' && rest[1] === '[') {
            const label = bracketed(rest.slice(1));
            const dest = label && destination(rest.slice(1 + label[1]));
            if (label && dest) {
                const alt = plain(parseInline(label[0], opts));
                const src = opts.images ? safeImageSrc(dest[0]) : null;
                const href = safeHref(dest[0]);
                flush();
                if (src) out.push({ t: 'img', src, alt });
                else if (href)
                    out.push({
                        t: 'link',
                        href,
                        c: [{ t: 'text', v: alt || href }],
                    });
                else text += alt;
                used = 1 + label[1] + dest[1];
            } else {
                text += ch;
                used = 1;
            }
        } else if (ch === '[') {
            const label = bracketed(rest);
            const dest = label && destination(rest.slice(label[1]));
            if (label && dest) {
                const href = safeHref(dest[0]);
                const c = parseInline(label[0], opts);
                if (href) {
                    flush();
                    out.push({ t: 'link', href, c });
                } else {
                    // An unsafe link keeps only its text.
                    flush();
                    out.push(...c);
                }
                used = label[1] + dest[1];
            } else {
                text += ch;
                used = 1;
            }
        } else if (
            (m = /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i.exec(rest)) &&
            safeHref(m[1]!)
        ) {
            flush();
            out.push({ t: 'link', href: m[1]!, c: [{ t: 'text', v: m[1]! }] });
            used = m[0].length;
        } else if (
            !isWord(prev) &&
            (m = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"*_~]/.exec(rest))
        ) {
            flush();
            out.push({ t: 'link', href: m[0], c: [{ t: 'text', v: m[0] }] });
            used = m[0].length;
        } else if (ch === '\n') {
            flush();
            // Trailing spaces before a newline (a hard break) are dropped.
            if (out.length) {
                const last = out[out.length - 1]!;
                if (last.t === 'text') last.v = last.v.replace(/ +$/, '');
            }
            out.push({ t: 'br' });
            used = 1;
        } else {
            text += ch;
            used = 1;
        }
        i += used;
    }
    flush();
    return out.filter((n) => n.t !== 'text' || n.v !== '');
}

// ── Blocks ─────────────────────────────────────────────────────────────────

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const HR = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}>/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*))?$/;
const TABLE_DELIM = /^ *\|? *:?-+:? *(?:\| *:?-+:? *)*\|? *$/;

/** The cells of a GFM table row (`| a | b |`), honouring `\|`. */
function cells(line: string): string[] {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    const out: string[] = [];
    let cur = '';
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '\\' && s[i + 1] === '|') {
            cur += '|';
            i++;
        } else if (s[i] === '|') {
            out.push(cur.trim());
            cur = '';
        } else cur += s[i];
    }
    out.push(cur.trim());
    return out;
}

function isTableStart(lines: string[], i: number): boolean {
    const head = lines[i];
    const delim = lines[i + 1];
    if (head === undefined || delim === undefined) return false;
    if (!head.includes('|') || !delim.includes('-')) return false;
    if (!TABLE_DELIM.test(delim)) return false;
    if (!delim.includes('|') && !head.trim().startsWith('|')) return false;
    return cells(head).length === cells(delim).length;
}

const leading = (s: string) => /^ */.exec(s)![0].length;

/** Parses a safe subset of Markdown into blocks (rendered as React, never as HTML). */
export function parseMarkdown(
    src: string,
    opts: MarkdownOptions = {},
): Block[] {
    const lines = src
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((l) => l.replace(/^\t+/, (t) => '    '.repeat(t.length)));
    return parseLines(lines, opts, 0);
}

function parseLines(
    lines: string[],
    opts: MarkdownOptions,
    depth: number,
): Block[] {
    const blocks: Block[] = [];
    let para: string[] = [];
    const endPara = () => {
        if (para.length)
            blocks.push({
                t: 'p',
                c: parseInline(para.join('\n').trim(), opts),
            });
        para = [];
    };
    let i = 0;
    while (i < lines.length) {
        const line = lines[i]!;
        const fence = FENCE.exec(line);
        if (fence && !(fence[1]![0] === '`' && fence[2]!.includes('`'))) {
            endPara();
            const mark = fence[1]!;
            const close = new RegExp(
                `^ {0,3}${mark[0] === '`' ? '`' : '~'}{${mark.length},}[ \\t]*$`,
            );
            const code: string[] = [];
            i++;
            while (i < lines.length && !close.test(lines[i]!))
                code.push(lines[i++]!);
            i++;
            blocks.push({ t: 'pre', v: code.join('\n') });
            continue;
        }
        if (HR.test(line)) {
            endPara();
            blocks.push({ t: 'hr' });
            i++;
            continue;
        }
        const h = HEADING.exec(line);
        if (h) {
            endPara();
            blocks.push({
                t: 'h',
                level: Math.min(h[1]!.length, 3) as 1 | 2 | 3,
                c: parseInline(h[2] ?? '', opts),
            });
            i++;
            continue;
        }
        if (QUOTE.test(line)) {
            endPara();
            const q: string[] = [];
            while (i < lines.length && QUOTE.test(lines[i]!))
                q.push(lines[i++]!.replace(/^ {0,3}> ?/, ''));
            blocks.push({
                t: 'quote',
                c: depth < 8 ? parseLines(q, opts, depth + 1) : [],
            });
            continue;
        }
        if (isTableStart(lines, i)) {
            endPara();
            const head = cells(line);
            const align: Align[] = cells(lines[i + 1]!).map((d) =>
                d.startsWith(':') && d.endsWith(':')
                    ? 'center'
                    : d.endsWith(':')
                      ? 'right'
                      : d.startsWith(':')
                        ? 'left'
                        : null,
            );
            i += 2;
            const rows: Inline[][][] = [];
            while (
                i < lines.length &&
                lines[i]!.trim() !== '' &&
                lines[i]!.includes('|') &&
                !interruptsTable(lines[i]!)
            ) {
                const r = cells(lines[i++]!);
                rows.push(head.map((_, k) => parseInline(r[k] ?? '', opts)));
            }
            blocks.push({
                t: 'table',
                align,
                head: head.map((c) => parseInline(c, opts)),
                rows,
            });
            continue;
        }
        const item = ITEM.exec(line);
        if (
            item &&
            leading(line) < 4 &&
            (para.length === 0 || item[3]?.trim())
        ) {
            endPara();
            const [list, next] = parseList(lines, i, opts, depth);
            blocks.push(list);
            i = next;
            continue;
        }
        if (line.trim() === '') {
            endPara();
            i++;
            continue;
        }
        para.push(line);
        i++;
    }
    endPara();
    return blocks;
}

function interruptsTable(line: string): boolean {
    return FENCE.test(line) || QUOTE.test(line) || HR.test(line);
}

/** Parses a list (with nested lists) starting at lines[i]. */
function parseList(
    lines: string[],
    i: number,
    opts: MarkdownOptions,
    depth: number,
): [Block, number] {
    const first = ITEM.exec(lines[i]!)!;
    const indent = first[1]!.length;
    const ordered = /\d/.test(first[2]!);
    const marker = first[2]!.slice(-1);
    const items: ListItem[] = [];
    while (i < lines.length) {
        const m = ITEM.exec(lines[i]!);
        if (
            !m ||
            m[1]!.length !== indent ||
            /\d/.test(m[2]!) !== ordered ||
            m[2]!.slice(-1) !== marker
        )
            break;
        let content = m[3] ?? '';
        const contentIndent = indent + m[2]!.length + 1;
        let checked: boolean | undefined;
        const task = /^\[([ xX])\](?:[ \t]+|$)(.*)$/.exec(content);
        if (task) {
            checked = task[1] !== ' ';
            content = task[2]!;
        }
        i++;
        // The item's own continuation lines, then nested blocks.
        const text = [content];
        while (
            i < lines.length &&
            lines[i]!.trim() !== '' &&
            leading(lines[i]!) >= contentIndent &&
            !ITEM.test(lines[i]!)
        ) {
            text.push(lines[i++]!.trim());
        }
        const sub: string[] = [];
        while (i < lines.length) {
            const l = lines[i]!;
            if (l.trim() === '') {
                let j = i;
                while (j < lines.length && lines[j]!.trim() === '') j++;
                if (j < lines.length && leading(lines[j]!) > indent) {
                    for (; i < j; i++) sub.push('');
                    continue;
                }
                break;
            }
            if (leading(l) <= indent) break;
            sub.push(l.slice(Math.min(leading(l), contentIndent)));
            i++;
        }
        const it: ListItem = { c: parseInline(text.join('\n'), opts) };
        if (checked !== undefined) it.checked = checked;
        if (sub.length && depth < 8) {
            const blocks = parseLines(sub, opts, depth + 1);
            if (blocks.length) it.sub = blocks;
        }
        items.push(it);
    }
    const list: Block = { t: ordered ? 'ol' : 'ul', items };
    if (ordered) {
        const start = parseInt(first[2]!, 10);
        if (start !== 1) list.start = start;
    }
    return [list, i];
}
