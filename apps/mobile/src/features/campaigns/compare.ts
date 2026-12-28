import type { Schemas } from '@/api/client';

/**
 * Port of the panel's comparison logic (apps/web/src/lib/compare.ts): the
 * selection in an address, the rows of the key figures and the sentences
 * under them. The files the server makes say the same
 * (apps/backend/internal/modules/campaigns/compare_report.go).
 */

export type Comparison = Schemas['CampaignComparison'];
export type Figures = Schemas['CampaignFigures'];
export type CompareColumn = Schemas['ComparisonColumn'];

export const COMPARE_MAX = 8;
export const WINDOWS = [1, 24, 72, 0] as const;
export type Window = (typeof WINDOWS)[number];
export const DEFAULT_WINDOW: Window = 72;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type Selection = {
    kind: 'labels' | 'campaigns';
    ids: string[];
    /** Labels every compared campaign must also have (kind labels). */
    within: string[];
    /** Days (YYYY-MM-DD) the campaigns started on or between. */
    from: string;
    to: string;
    window: Window;
};

const idsOf = (v: string | undefined) =>
    [...new Set((v ?? '').split(',').filter((x) => UUID.test(x)))].slice(
        0,
        COMPARE_MAX,
    );
const dayOf = (v: string | undefined) => (DAY.test(v ?? '') ? v! : '');

/** The selection in the address; anything malformed is left out. */
export function parseSelection(
    sp: Record<string, string | undefined>,
): Selection {
    const campaigns = idsOf(sp.campaigns);
    const labels = idsOf(sp.labels);
    const kind =
        campaigns.length > 0 || (labels.length === 0 && sp.by === 'campaigns')
            ? 'campaigns'
            : 'labels';
    const window = WINDOWS.find((w) => w === Number(sp.window || NaN));
    const own = kind === 'labels';
    return {
        kind,
        ids: own ? labels : campaigns,
        within: own ? idsOf(sp.within) : [],
        from: own ? dayOf(sp.from) : '',
        to: own ? dayOf(sp.to) : '',
        window: window ?? DEFAULT_WINDOW,
    };
}

/** The screen's address of a selection, as in the panel. */
export function comparePath(s: Selection): string {
    const q: string[] = [];
    if (s.ids.length > 0) q.push(`${s.kind}=${s.ids.join(',')}`);
    else if (s.kind === 'campaigns') q.push('by=campaigns');
    if (s.kind === 'labels') {
        if (s.within.length > 0) q.push(`within=${s.within.join(',')}`);
        if (s.from) q.push(`from=${s.from}`);
        if (s.to) q.push(`to=${s.to}`);
    }
    if (s.window !== DEFAULT_WINDOW) q.push(`window=${s.window}`);
    return `/campaigns/compare${q.length > 0 ? `?${q.join('&')}` : ''}`;
}

export const EMPTY_SELECTION: Selection = {
    kind: 'labels',
    ids: [],
    within: [],
    from: '',
    to: '',
    window: DEFAULT_WINDOW,
};

const nextDay = (day: string) =>
    new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000)
        .toISOString()
        .slice(0, 10);

/** What the API is asked; midnight is the member's (toUtc). */
export function compareRequest(
    s: Selection,
    toUtc: (local: string) => Date | null,
) {
    const at = (day: string) => toUtc(`${day}T00:00`)?.toISOString();
    return s.kind === 'campaigns'
        ? { campaign_ids: s.ids, window_hours: s.window }
        : {
              label_ids: s.ids,
              ...(s.within.length > 0 ? { within: s.within } : {}),
              ...(s.from ? { from: at(s.from) } : {}),
              ...(s.to ? { to: at(nextDay(s.to)) } : {}),
              window_hours: s.window,
          };
}

export type Words = (
    key: string,
    vars?: Record<string, string | number>,
) => string;

export type CompareFormat = {
    /** The shared words (compare.x.*). */
    x: Words;
    has: (key: string) => boolean;
    number: (n: number) => string;
    percent: (v: number | null | undefined) => string;
    amount: (v: string | number | null | undefined, currency: string) => string;
    date: (day: string) => string;
    /** "08:30" the way the member reads a time of day. */
    time: (hhmm: string) => string;
};

export function rateOf(f: Figures, key: string) {
    return (
        f.rates.find((r) => r.key === key) ?? {
            key,
            count: 0,
            of: 0,
            value: null,
        }
    );
}

/** A length of time in its two largest units: "3 h 20 min". */
export function duration(
    x: Words,
    number: (n: number) => string,
    minutes: number | null | undefined,
): string {
    if (minutes == null) return '—';
    const m = Math.round(minutes);
    const u = (key: string, n: number) => x(key, { n: number(n) });
    const two = (a: string, b: string, n: number, rest: number) =>
        rest === 0 ? u(a, n) : `${u(a, n)} ${u(b, rest)}`;
    if (m < 60) return u('u_min', m);
    if (m < 48 * 60) return two('u_hour', 'u_min', Math.floor(m / 60), m % 60);
    return two(
        'u_day',
        'u_hour',
        Math.floor(m / 1440),
        Math.floor((m % 1440) / 60),
    );
}

export type FigureCell = { main: string; sub?: string };
export type FigureRow = {
    id: string;
    label: string;
    cells: FigureCell[];
    /** Place of each value between 0 and the largest (for a bar). */
    shares?: number[];
};

const COUNTS = [
    ['audience'],
    ['blocked'],
    ['sent'],
    ['delivered', 'delivery'],
    ['read', 'read'],
    ['replied', 'reply'],
    ['positive', 'positive'],
    ['neutral', 'neutral'],
    ['negative', 'negative'],
    ['tapped', 'tap'],
    ['opted_out', 'opt_out'],
    ['failed', 'failed'],
    ['retrying'],
    ['pending'],
    ['cancelled'],
    ['unknown'],
] as const;
const ALWAYS = new Set([
    'audience',
    'sent',
    'delivered',
    'read',
    'replied',
    'failed',
]);

export function currenciesOf(figures: Figures[]): string[] {
    return [
        ...new Set(figures.flatMap((f) => f.costs.map((m) => m.currency))),
    ].sort();
}

/** The key figures, one cell per column; rows that are all zero and say
 * nothing are left out. */
export function figureRows(figures: Figures[], f: CompareFormat): FigureRow[] {
    const rows: FigureRow[] = [];
    for (const [key, rate] of COUNTS) {
        const counts = figures.map((v) => v[key]);
        if (!ALWAYS.has(key) && counts.every((n) => n === 0)) continue;
        const values = figures.map((v) =>
            rate ? (rateOf(v, rate).value ?? 0) : v[key],
        );
        const top = Math.max(...values, 0);
        rows.push({
            id: key,
            label: f.x(key),
            shares: values.map((v) => (top > 0 ? v / top : 0)),
            cells: figures.map((v) => {
                if (!rate) return { main: f.number(v[key]) };
                const r = rateOf(v, rate);
                return {
                    main: f.percent(r.value),
                    sub: `${f.number(r.count)} / ${f.number(r.of)}`,
                };
            }),
        });
    }
    const currencies = currenciesOf(figures);
    for (const currency of currencies) {
        for (const [id, of] of [
            ['cost', 'amount'],
            ['per_delivered', 'per_delivered'],
            ['per_read', 'per_read'],
            ['per_reply', 'per_reply'],
        ] as const) {
            const values = figures.map(
                (v) => v.costs.find((m) => m.currency === currency)?.[of],
            );
            if (values.every((v) => v == null)) continue;
            rows.push({
                id: currencies.length > 1 ? `${id}-${currency}` : id,
                label: f.x(id),
                cells: values.map((v) => ({ main: f.amount(v, currency) })),
            });
        }
    }
    for (const [id, of] of [
        ['read_time', 'read_minutes'],
        ['reply_time', 'reply_minutes'],
    ] as const)
        rows.push({
            id,
            label: f.x(id),
            cells: figures.map((v) => ({
                main: duration(f.x, f.number, v[of]),
            })),
        });
    return rows;
}

/** What can be said about one rate's difference; '' when there is nothing. */
export function chanceText(c: Comparison, metric: string, x: Words): string {
    const v = c.chances.find((y) => y.metric === metric);
    if (!v || v.verdict === 'too_few' || v.verdict === 'shared') return '';
    if (v.verdict !== 'likely' && v.verdict !== 'maybe')
        return x(
            v.verdict === 'few_campaigns'
                ? 'chance_few_campaigns'
                : 'chance_chance',
        );
    const leader = c.columns.find((y) => y.id === v.leader)?.name;
    return leader
        ? x(`chance_${v.verdict}`, { leader })
        : x(`chance_${v.verdict}_none`);
}

/** The sentence for the whole comparison: why nothing is said, or what the
 * calculation does not cover. */
export function chanceNote(c: Comparison, x: Words): string {
    if (c.chances.length === 0) return '';
    if (c.chances.some((v) => v.verdict === 'shared'))
        return x('chance_shared');
    if (c.chances.every((v) => v.verdict === 'too_few'))
        return x('chance_too_few');
    return x('chance_note');
}

export function differenceValue(
    kind: string,
    value: string,
    f: CompareFormat,
): string {
    const or = (key: string) => (f.has(key) ? f.x(key) : value);
    switch (kind) {
        case 'audience': {
            const at = value.indexOf(':');
            return audienceName(
                at < 0 ? value : value.slice(0, at),
                at < 0 ? '' : value.slice(at + 1),
                f,
            );
        }
        case 'category':
            return or(`c_${value}`);
        case 'header':
            return or(`h_${value}`);
        case 'weekday':
            return or(`d${value}`);
        case 'period':
            return DAY.test(value) ? f.date(value) : value;
        case 'hour':
            return f.time(value);
        case 'duration':
            return duration(f.x, f.number, Number(value) / 60);
        case 'age':
            return duration(f.x, f.number, Number(value) * 60);
    }
    return value || f.x('none');
}

export function audienceName(
    kind: string,
    name: string,
    f: Pick<CompareFormat, 'x' | 'has'>,
): string {
    const k = f.has(`a_${kind}`) ? f.x(`a_${kind}`) : kind;
    return name ? `${k}: ${name}` : k;
}

/** What to keep in mind when reading the numbers. */
export function compareNotes(c: Comparison, f: CompareFormat): string[] {
    const { x, number } = f;
    const out: string[] = [];
    const count = (key: string, n: number) => {
        if (n > 0) out.push(x(key, { count: number(n) }));
    };
    const waiting = c.campaigns.filter((k) => !k.window_reached);
    if (c.kind === 'campaigns')
        for (const k of waiting) out.push(x('note_young', { name: k.name }));
    else count('note_waiting', waiting.length);
    if (c.columns.length > 1)
        out.push(
            x('people', {
                people: number(c.people),
                several: number(c.in_several),
            }),
        );
    count('note_shared', c.shared_ids.length);
    count('note_left_out', c.left_out);
    count(
        'note_untimed',
        c.campaigns.reduce((n, k) => n + k.figures.untimed, 0),
    );
    if (currenciesOf(c.campaigns.map((k) => k.figures)).length > 1)
        out.push(x('note_currencies'));
    if (c.campaigns.some((k) => k.figures.unpriced > 0))
        out.push(x('note_unpriced'));
    out.push(x('note_now'), x('note_no_orders'));
    return out;
}

export type CurvePoint = { hour: number } & Record<string, number | null>;

/** The reply rate after each hour since the start, one key per column id
 * (at most a week). Empty without replies. */
export function replyCurve(columns: CompareColumn[]): CurvePoint[] {
    const last = Math.max(
        -1,
        ...columns.flatMap((c) => c.figures.reply_hours.map((h) => h.hour)),
    );
    if (last < 0) return [];
    const hours = Math.min(Math.max(last + 1, 6), 168);
    const total: Record<string, number> = {};
    const point = (hour: number): CurvePoint => {
        const p: CurvePoint = { hour };
        for (const c of columns)
            p[c.id] =
                c.figures.delivered > 0
                    ? (total[c.id] ?? 0) / c.figures.delivered
                    : null;
        return p;
    };
    const out = [point(0)];
    for (let h = 0; h < hours; h++) {
        for (const c of columns)
            total[c.id] =
                (total[c.id] ?? 0) +
                (c.figures.reply_hours.find((y) => y.hour === h)?.count ?? 0);
        out.push(point(h + 1));
    }
    return out;
}

/** The different messages that were sent, with the campaigns of each. */
export function messagesOf(c: Comparison) {
    const out: {
        template: Comparison['campaigns'][number]['template'];
        names: string[];
    }[] = [];
    const at = new Map<string, (typeof out)[number]>();
    for (const k of c.campaigns) {
        const key = JSON.stringify([
            k.template.name,
            k.template.language,
            k.template.params,
        ]);
        let m = at.get(key);
        if (!m) {
            m = { template: k.template, names: [] };
            at.set(key, m);
            out.push(m);
        }
        m.names.push(k.name);
    }
    return out;
}

export type ReasonRow = { id: string; label: string; counts: number[] };

/** Why messages failed, one count per column, the most frequent first. */
export function failureRows(
    columns: CompareColumn[],
    f: Pick<CompareFormat, 'x' | 'has'>,
): ReasonRow[] {
    const rows = new Map<string, ReasonRow>();
    columns.forEach((c, i) => {
        for (const r of c.figures.failures) {
            const id = `${r.class}:${r.code}`;
            const name = f.has(`f_${r.class}`)
                ? f.x(`f_${r.class}`)
                : f.x('other');
            const row = rows.get(id) ?? {
                id,
                label: r.code ? `${name} (${r.code})` : name,
                counts: columns.map(() => 0),
            };
            row.counts[i]! += r.count;
            rows.set(id, row);
        }
    });
    const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
    return [...rows.values()].sort((a, b) => sum(b.counts) - sum(a.counts));
}
