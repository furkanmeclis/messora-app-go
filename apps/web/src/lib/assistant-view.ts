import type { Schemas } from '@/lib/types';

/**
 * Charts and tables of the assistant (docs/ASSISTANT.md, "Charts, tables and
 * questions"), free of React: how a value is written, and sorting,
 * searching and paging a table. Mirrored by the app's
 * apps/mobile/src/features/assistant/view.ts.
 */

export type AssistantChart = Schemas['AssistantChart'];
export type AssistantTable = Schemas['AssistantTable'];
export type AssistantQuestion = Schemas['AssistantQuestion'];
export type ViewColumn = AssistantTable['columns'][number];
export type ViewRow = AssistantTable['rows'][number];
export type Kind = ViewColumn['kind'] | 'category';

/** How values are written in the reader's language. */
export type ViewFormat = {
    number: (v: number) => string;
    percent: (ratio: number) => string;
    amount: (v: number, currency?: string) => string;
    /** A whole day ("2026-12-01") has no time zone. */
    date: (iso: string, wholeDay: boolean) => string;
    dateTime: (iso: string) => string;
    yes: string;
    no: string;
    /** A state such as APPROVED in words. */
    word: (v: string) => string;
};

export const EMPTY = '—';
export const PAGE_SIZE = 10;

const DAY = /^\d{4}-\d\d-\d\d$/;

export function formatValue(
    f: ViewFormat,
    v: unknown,
    kind: Kind,
    currency?: string,
): string {
    if (v === null || v === undefined || v === '') return EMPTY;
    if (typeof v === 'boolean') return v ? f.yes : f.no;
    if (typeof v === 'number')
        return kind === 'ratio'
            ? f.percent(v)
            : kind === 'money'
              ? f.amount(v, currency)
              : f.number(v);
    const s = String(v);
    if (kind === 'status') return f.word(s);
    if (kind === 'date' || kind === 'datetime') {
        if (Number.isNaN(Date.parse(s))) return s;
        if (DAY.test(s)) return f.date(s, true);
        return kind === 'date' ? f.date(s, false) : f.dateTime(s);
    }
    return s;
}

export const isFigure = (kind: Kind): boolean =>
    kind === 'number' || kind === 'ratio' || kind === 'money';

/** A chart's numbers as a table: a row per category. */
export function chartTable(
    c: AssistantChart,
    itemLabel: string,
): AssistantTable {
    return {
        title: c.title,
        partial: c.partial,
        columns: [
            { label: itemLabel, kind: c.category_kind },
            ...c.series.map((s) => ({
                label: s.label,
                kind: c.unit,
                currency: c.currency,
            })),
        ],
        rows: c.categories.map((name, i) => ({
            cells: [name, ...c.series.map((s) => s.values[i] ?? null)],
        })),
    };
}

export type Sort = { column: number; desc: boolean };

/** The next order of a column: ascending, descending, as it came. */
export function nextSort(sort: Sort | null, column: number): Sort | null {
    if (sort?.column !== column) return { column, desc: false };
    return sort.desc ? null : { column, desc: true };
}

/** The rows a search leaves, in order; empty cells stay last either way. */
export function viewRows(
    t: AssistantTable,
    f: ViewFormat,
    opts: {
        q: string;
        sort: Sort | null;
        fold: (s: string) => string;
        compare: (a: string, b: string) => number;
    },
): ViewRow[] {
    const needle = opts.fold(opts.q.trim());
    const shown = needle
        ? t.rows.filter((r) =>
              r.cells.some((v, i) => {
                  const c = t.columns[i];
                  return (
                      c !== undefined &&
                      opts
                          .fold(formatValue(f, v, c.kind, c.currency))
                          .includes(needle)
                  );
              }),
          )
        : t.rows;
    const { sort } = opts;
    if (!sort) return shown;
    const kind = t.columns[sort.column]?.kind;
    const dated = kind === 'date' || kind === 'datetime';
    return [...shown].sort((a, b) => {
        const x = a.cells[sort.column];
        const y = b.cells[sort.column];
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        const c =
            typeof x === 'number' && typeof y === 'number'
                ? x - y
                : dated
                  ? Date.parse(String(x)) - Date.parse(String(y))
                  : opts.compare(String(x), String(y));
        return sort.desc ? -c : c;
    });
}

/** Whether the choice so far is an answer. */
export function canAnswer(
    q: AssistantQuestion,
    selected: readonly string[],
    other: string,
): boolean {
    return selected.length > 0 || (q.allow_other && other.trim() !== '');
}

/** The selection after a tap: one of a few, or any number. */
export function toggle(
    q: AssistantQuestion,
    selected: readonly string[],
    id: string,
): string[] {
    if (q.kind !== 'multiple') return [id];
    return selected.includes(id)
        ? selected.filter((x) => x !== id)
        : [...selected, id];
}

/** A row opens only the panel's own pages. */
export function recordHref(href: string | undefined): string | null {
    return href && /^\/(?![/\\])/.test(href) ? href : null;
}
