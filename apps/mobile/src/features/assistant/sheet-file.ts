import { strFromU8, unzipSync } from 'fflate';

/*
 * Reads an Excel or CSV file for the preview: names of the sheets, and the
 * first rows as text. Only for looking; nothing in a file is run, a formula
 * is shown with the value the file holds. Pure: unit-tested.
 */

export type SheetCell = { text: string; formula?: string; right?: boolean };
export type Sheet = {
    name: string;
    rows: SheetCell[][];
    /** There were more rows or columns than the preview takes. */
    cut: boolean;
};

export const MAX_ROWS = 500;
export const MAX_COLUMNS = 40;
/** A larger file is downloaded instead. */
export const MAX_PREVIEW_BYTES = 4 << 20;
/** What one part of the file may unpack to. */
const MAX_PART = 40 << 20;

const ENTITIES: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
};
const code = (n: number) => {
    try {
        return String.fromCodePoint(n);
    } catch {
        return '';
    }
};
const unescape = (s: string) =>
    s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, e: string) =>
        e[0] !== '#'
            ? (ENTITIES[e] ?? whole)
            : code(
                  e[1]?.toLowerCase() === 'x'
                      ? parseInt(e.slice(2), 16)
                      : parseInt(e.slice(1), 10),
              ),
    );

const attr = (tag: string, name: string): string | undefined => {
    const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag);
    return m ? unescape(m[1]!) : undefined;
};

/** The words of a string part: its `<t>`s joined, without the phonetics. */
const wordsOf = (xml: string) =>
    [
        ...xml
            .replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
            .matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g),
    ]
        .map((m) => unescape(m[1]!))
        .join('');

/** 0 for "A7", 27 for "AB1". */
export const columnOf = (ref: string): number =>
    [...(/^[A-Z]+/.exec(ref)?.[0] ?? 'A')].reduce(
        (n, c) => n * 26 + c.charCodeAt(0) - 64,
        0,
    ) - 1;

export const columnName = (i: number): string =>
    (i >= 26 ? columnName(Math.floor(i / 26) - 1) : '') +
    String.fromCharCode(65 + (i % 26));

/** Which cell styles show a date. */
function dateStyles(xml: string): boolean[] {
    const custom = new Map<string, string>();
    for (const [, tag] of xml.matchAll(/<numFmt\s([^>]*)>/g))
        custom.set(
            attr(tag!, 'numFmtId') ?? '',
            attr(tag!, 'formatCode') ?? '',
        );
    const xfs = /<cellXfs[\s\S]*?<\/cellXfs>/.exec(xml)?.[0] ?? '';
    return [...xfs.matchAll(/<xf\s([^>]*)>/g)].map(([, tag]) => {
        const id = attr(tag!, 'numFmtId') ?? '0';
        const n = Number(id);
        if ((n >= 14 && n <= 22) || (n >= 45 && n <= 47)) return true;
        const bare = (custom.get(id) ?? '').replace(
            /"[^"]*"|\[[^\]]*\]|\\./g,
            '',
        );
        return /[ymdhs]/i.test(bare);
    });
}

/** Excel's day number as a UTC time. */
const dayToDate = (n: number) => new Date(Math.round((n - 25569) * 86_400_000));

export type SheetWords = {
    number: (v: number) => string;
    /** `clock`: the value has a time of day. */
    date: (d: Date, clock: boolean) => string;
};

export function readWorkbook(bytes: Uint8Array, w: SheetWords): Sheet[] {
    const wanted =
        /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/;
    const parts = unzipSync(bytes, {
        filter: (f) => wanted.test(f.name) && f.originalSize <= MAX_PART,
    });
    const part = (name: string) => (parts[name] ? strFromU8(parts[name]) : '');
    const targets = new Map<string, string>();
    for (const [, tag] of part('xl/_rels/workbook.xml.rels').matchAll(
        /<Relationship\s([^>]*)>/g,
    ))
        targets.set(
            attr(tag!, 'Id') ?? '',
            (attr(tag!, 'Target') ?? '').replace(/^\/?(xl\/)?/, 'xl/'),
        );
    const strings = [
        ...part('xl/sharedStrings.xml').matchAll(
            /<si>([\s\S]*?)<\/si>|<si\s*\/>/g,
        ),
    ].map((m) => wordsOf(m[1] ?? ''));
    const dates = dateStyles(part('xl/styles.xml'));
    return [...part('xl/workbook.xml').matchAll(/<sheet\s([^>]*)>/g)].flatMap(
        ([, tag]) => {
            const xml = part(targets.get(attr(tag!, 'r:id') ?? '') ?? '');
            if (!xml || (attr(tag!, 'state') ?? 'visible') !== 'visible')
                return [];
            return [
                {
                    name: attr(tag!, 'name') ?? '',
                    ...readRows(xml, strings, dates, w),
                },
            ];
        },
    );
}

function readRows(
    xml: string,
    strings: string[],
    dates: boolean[],
    w: SheetWords,
): Pick<Sheet, 'rows' | 'cut'> {
    const rows: SheetCell[][] = [];
    let cut = false;
    const row = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
    for (let m = row.exec(xml); m; m = row.exec(xml)) {
        const at = Number(attr(m[1]!, 'r') ?? rows.length + 1) - 1;
        if (at >= MAX_ROWS) {
            cut = true;
            break;
        }
        // Empty rows in between keep their numbers.
        while (rows.length < at) rows.push([]);
        const cells: SheetCell[] = [];
        for (const c of (m[2] ?? '').matchAll(
            /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
        )) {
            const ref = attr(c[1]!, 'r');
            const i = ref ? columnOf(ref) : cells.length;
            if (i >= MAX_COLUMNS) {
                cut = true;
                continue;
            }
            while (cells.length < i) cells.push({ text: '' });
            cells[i] = cell(c[1]!, c[2] ?? '', strings, dates, w);
        }
        rows[at] = cells;
    }
    return { rows, cut };
}

function cell(
    tag: string,
    inner: string,
    strings: string[],
    dates: boolean[],
    w: SheetWords,
): SheetCell {
    const type = attr(tag, 't') ?? 'n';
    const raw = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner)?.[1];
    const f = /<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/.exec(inner)?.[1];
    const formula = f ? { formula: `=${unescape(f)}` } : {};
    if (type === 'inlineStr') return { text: wordsOf(inner), ...formula };
    if (raw === undefined) return { text: '', ...formula };
    if (type === 's') return { text: strings[Number(raw)] ?? '', ...formula };
    if (type === 'n') {
        const n = Number(raw);
        if (!Number.isFinite(n)) return { text: unescape(raw), ...formula };
        const text = dates[Number(attr(tag, 's') ?? 0)]
            ? w.date(dayToDate(n), n % 1 !== 0)
            : w.number(n);
        return { text, right: true, ...formula };
    }
    return { text: unescape(raw), ...formula };
}

/** Comma, semicolon or tab separated values, quoted as usual. */
export function readCsv(bytes: Uint8Array, name: string): Sheet[] {
    const text = strFromU8(bytes).replace(/^\uFEFF/, '');
    const first = text.slice(0, text.search(/\r|\n|$/));
    const by = [',', ';', '\t'].reduce((a, b) =>
        first.split(b).length > first.split(a).length ? b : a,
    );
    const rows: SheetCell[][] = [];
    let row: SheetCell[] = [];
    let word = '';
    let quoted = false;
    let cut = false;
    const end = () => {
        if (row.length < MAX_COLUMNS) row.push({ text: word });
        else cut = true;
        word = '';
    };
    for (let i = 0; i < text.length; i++) {
        const ch = text[i]!;
        if (quoted) {
            if (ch !== '"') word += ch;
            else if (text[i + 1] === '"') {
                word += '"';
                i++;
            } else quoted = false;
        } else if (ch === '"' && word === '') quoted = true;
        else if (ch === by) end();
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            end();
            rows.push(row);
            row = [];
            if (rows.length >= MAX_ROWS) {
                cut ||= i + 1 < text.length;
                return [{ name, rows, cut }];
            }
        } else word += ch;
    }
    if (word || row.length) {
        end();
        rows.push(row);
    }
    return [{ name, rows, cut }];
}
