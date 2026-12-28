import { parseComponents } from './templates.ts';

/**
 * Searching templates by everything they say. Matching ignores case,
 * accents, Turkish letters and WhatsApp's formatting marks; the positions
 * it finds are those of the original text, so a highlight covers the right
 * characters. apps/mobile/src/features/templates/search.ts is the same.
 */

export type Range = { start: number; end: number };

/** Marks WhatsApp formats with: "*Win*ter" is found by "winter". */
const MARKS = /[*_~`]/;

/** Text to search in, and where in the original each of its characters is. */
export function foldWithMap(text: string): { folded: string; at: Range[] } {
    let folded = '';
    const at: Range[] = [];
    let i = 0;
    for (const char of text) {
        const start = i;
        i += char.length;
        // An accent typed as its own character belongs to the letter before.
        if (/\p{M}/u.test(char)) {
            const last = at[at.length - 1];
            if (last?.end === start) last.end = i;
            continue;
        }
        if (MARKS.test(char)) continue;
        const out = char
            .toLowerCase()
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .replace(/ı/g, 'i');
        for (let k = 0; k < out.length; k++) {
            folded += out[k];
            at.push({ start, end: i });
        }
    }
    return { folded, at };
}

/** The words of a search; all of them have to occur. */
export function searchWords(query: string): string[] {
    const words = query
        .split(/\s+/)
        .map((w) => foldWithMap(w).folded)
        .filter(Boolean);
    return [...new Set(words)];
}

/** Where words occur in text, in order and without overlaps. */
export function findRanges(text: string, words: string[]): Range[] {
    if (words.length === 0 || !text) return [];
    const { folded, at } = foldWithMap(text);
    const found: Range[] = [];
    for (const w of words) {
        for (
            let i = folded.indexOf(w);
            i >= 0;
            i = folded.indexOf(w, i + w.length)
        ) {
            found.push({
                start: at[i]!.start,
                end: at[i + w.length - 1]!.end,
            });
        }
    }
    found.sort((a, b) => a.start - b.start || a.end - b.end);
    const out: Range[] = [];
    for (const r of found) {
        const last = out[out.length - 1];
        if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);
        else out.push({ ...r });
    }
    return out;
}

export type TextPart = { text: string; hit: boolean };

/** Splits text[from, to) into runs in and outside ranges. */
export function splitRanges(
    text: string,
    ranges: Range[],
    from = 0,
    to = text.length,
): TextPart[] {
    const out: TextPart[] = [];
    let i = from;
    for (const r of ranges) {
        const start = Math.max(r.start, i);
        const end = Math.min(r.end, to);
        if (end <= start) continue;
        if (start > i) out.push({ text: text.slice(i, start), hit: false });
        out.push({ text: text.slice(start, end), hit: true });
        i = end;
    }
    if (i < to) out.push({ text: text.slice(i, to), hit: false });
    return out;
}

/** Parts of a template that a search looks into. */
export type SearchPart =
    | 'name'
    | 'language'
    | 'header'
    | 'body'
    | 'footer'
    | 'button'
    | 'offer'
    | 'tag'
    // Not on a card of the list: it says where the match is.
    | 'moreButtons'
    | 'link'
    | 'phone'
    | 'cards';

export const HIDDEN_PARTS = ['moreButtons', 'link', 'phone', 'cards'] as const;
export type HiddenPart = (typeof HIDDEN_PARTS)[number];

type Searchable = {
    name: string;
    language: string;
    components: unknown;
    tags?: { name: string }[];
};

function partsOf(t: Searchable): { part: SearchPart; text: string }[] {
    const p = parseComponents(t.components);
    const out: { part: SearchPart; text: string }[] = [
        { part: 'name', text: t.name },
        { part: 'language', text: t.language },
        { part: 'body', text: p.body },
    ];
    const add = (part: SearchPart, text?: string) => {
        if (text) out.push({ part, text });
    };
    add('header', p.header);
    add('footer', p.footer);
    add('offer', p.lto?.text);
    // The preview shows two buttons and "see all" when there are over three.
    const visible = p.buttons.length > 3 ? 2 : 3;
    p.buttons.forEach((b, i) => {
        add(i < visible ? 'button' : 'moreButtons', b.text);
        add('link', b.url);
        add('phone', b.phone_number);
    });
    for (const c of p.cards) {
        add('cards', c.body);
        for (const b of c.buttons) {
            add('cards', b.text);
            add('cards', b.url);
            add('cards', b.phone_number);
        }
    }
    for (const tag of t.tags ?? []) add('tag', tag.name);
    return out;
}

/**
 * Whether every word occurs somewhere in the template (null: no), and the
 * parts not shown in the list that hold a word found nowhere else.
 */
export function matchTemplate(
    t: Searchable,
    words: string[],
): { hidden: HiddenPart[] } | null {
    if (words.length === 0) return { hidden: [] };
    const parts = partsOf(t).map((x) => ({
        part: x.part,
        folded: foldWithMap(x.text).folded,
    }));
    const hidden = new Set<HiddenPart>();
    for (const w of words) {
        const at = parts.filter((x) => x.folded.includes(w));
        if (at.length === 0) return null;
        const secret = at.filter((x) =>
            (HIDDEN_PARTS as readonly string[]).includes(x.part),
        );
        if (secret.length === at.length)
            for (const x of secret) hidden.add(x.part as HiddenPart);
    }
    return { hidden: HIDDEN_PARTS.filter((x) => hidden.has(x)) };
}
