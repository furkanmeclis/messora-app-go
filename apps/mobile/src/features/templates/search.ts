import type { Schemas } from '@/api/client';
import { fillVariables, parseComponents } from '@/features/inbox/templates';

import { exampleText } from './examples';
import { languageName } from './languages';

/**
 * Searching templates by everything they say, ported from the panel
 * (apps/web/src/lib/template-search.ts). Matching ignores case, accents,
 * Turkish letters and WhatsApp's formatting marks; the positions it finds
 * are those of the original text, so a highlight covers the right
 * characters. Only the parts differ: the app's card shows the example
 * values in place of the variables, up to three buttons and no footer.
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
export function findRanges(text: string, words: readonly string[]): Range[] {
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
    ranges: readonly Range[],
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

/** Buttons a template's card shows. */
export const CARD_BUTTONS = 3;

/** Parts of a template that its card does not show, in the order named. */
export const HIDDEN_PARTS = [
    'footer',
    'moreButtons',
    'link',
    'phone',
    'cards',
] as const;
export type HiddenPart = (typeof HIDDEN_PARTS)[number];

type Template = Schemas['Template'];

/** What a template says; `hidden` where its card does not show it. */
function partsOf(t: Template): { text: string; hidden?: HiddenPart }[] {
    const p = parseComponents(t.components);
    const ex = exampleText(t);
    const out: { text: string; hidden?: HiddenPart }[] = [];
    const add = (text?: string, hidden?: HiddenPart) => {
        if (text) out.push({ text, hidden });
    };
    add(t.name);
    add(t.language);
    add(languageName(t.language));
    add(fillVariables(p.body, ex.body));
    add(p.header && fillVariables(p.header, ex.header));
    add(p.footer, 'footer');
    add(p.lto?.text);
    p.buttons.forEach((b, i) => {
        add(b.text, i < CARD_BUTTONS ? undefined : 'moreButtons');
        add(b.url, 'link');
        add(b.phone_number, 'phone');
    });
    for (const c of p.cards) {
        add(c.body, 'cards');
        for (const b of c.buttons) {
            add(b.text, 'cards');
            add(b.url, 'cards');
            add(b.phone_number, 'cards');
        }
    }
    for (const tag of t.tags ?? []) add(tag.name);
    return out;
}

/**
 * Whether every word occurs somewhere in the template (null: no), and the
 * parts not shown on its card that hold a word found nowhere else.
 */
export function matchTemplate(
    t: Template,
    words: readonly string[],
): { hidden: HiddenPart[] } | null {
    if (words.length === 0) return { hidden: [] };
    const parts = partsOf(t).map((x) => ({
        hidden: x.hidden,
        folded: foldWithMap(x.text).folded,
    }));
    const hidden = new Set<HiddenPart>();
    for (const w of words) {
        const at = parts.filter((x) => x.folded.includes(w));
        if (at.length === 0) return null;
        if (at.every((x) => x.hidden))
            for (const x of at) hidden.add(x.hidden!);
    }
    return { hidden: HIDDEN_PARTS.filter((x) => hidden.has(x)) };
}

/**
 * The text from a little before its first match when that lies further in
 * than a card's few lines show ("…" stands for what is left out).
 */
export function excerpt(
    text: string,
    words: readonly string[],
    visible = 90,
): string {
    const first = findRanges(text, words)[0];
    if (!first) return text;
    const lines = text.slice(0, first.start).split('\n').length;
    if (first.end <= visible && lines <= 3) return text;
    const near = text.slice(0, Math.max(0, first.start - 20));
    // From a word's start, on the match's own line when it is short.
    const space = Math.max(
        near.search(/\s\S*$/),
        text.lastIndexOf('\n', first.start - 1),
    );
    return space < 0 ? text : `…${text.slice(space + 1)}`;
}
