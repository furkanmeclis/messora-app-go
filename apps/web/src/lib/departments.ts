// Departments (the Departmanlar package): pure helpers of the setup wizard
// and the department screens. The server checks everything again; these
// only keep the forms honest.

/** A department code from its name: lower-case ASCII with Turkish letters
 * folded, spaces and punctuation as single hyphens, at most 32 characters. */
export function suggestCode(name: string): string {
    const folded = name
        .replace(/İ/g, 'i')
        .replace(/I/g, 'ı')
        .toLocaleLowerCase('tr')
        .replace(/ı/g, 'i')
        .replace(/ş/g, 's')
        .replace(/ğ/g, 'g')
        .replace(/ü/g, 'u')
        .replace(/ö/g, 'o')
        .replace(/ç/g, 'c')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '');
    return folded
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[-_]+|[-_]+$/g, '')
        .slice(0, 32)
        .replace(/[-_]+$/g, '');
}

/** A department as the wizard collects it (key is local to the form). */
export type WizardDepartment = {
    key: string;
    id?: string;
    name: string;
    code: string;
    description?: string;
    leads: string[];
    members: string[];
};

export type WizardState = {
    departments: WizardDepartment[];
    defaultKey: string | null;
};

/** The wizard can finish with at least one department, each named with a
 * code and a lead, and one of them the default. */
export function canFinish(s: WizardState): boolean {
    if (s.departments.length === 0 || !s.defaultKey) return false;
    if (!s.departments.some((d) => d.key === s.defaultKey)) return false;
    return s.departments.every(
        (d) =>
            d.name.trim() !== '' && d.code.trim() !== '' && d.leads.length > 0,
    );
}

export type Span = { start: string; end: string };
export type BusinessHours = Partial<
    Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', Span[]>
>;

export const WEEKDAYS = [
    'mon',
    'tue',
    'wed',
    'thu',
    'fri',
    'sat',
    'sun',
] as const;

const TIME = /^([01]\d|2[0-4]):([0-5]\d)$/;

function minutes(t: string): number | null {
    const m = TIME.exec(t);
    if (!m) return null;
    const v = Number(m[1]) * 60 + Number(m[2]);
    return v > 24 * 60 ? null : v;
}

/** The error key of business hours, null when valid (the rules of the
 * server's ParseHours: "HH:MM", end after start, at most 3 spans a day,
 * no overlap). Empty hours mean around the clock. */
export function businessHoursValid(
    h: BusinessHours | null | undefined,
): 'badTime' | 'endBeforeStart' | 'tooManySpans' | 'overlap' | null {
    if (!h) return null;
    for (const day of WEEKDAYS) {
        const spans = h[day] ?? [];
        if (spans.length > 3) return 'tooManySpans';
        const parsed: [number, number][] = [];
        for (const s of spans) {
            const a = minutes(s.start);
            const b = minutes(s.end);
            if (a === null || b === null) return 'badTime';
            if (b <= a) return 'endBeforeStart';
            parsed.push([a, b]);
        }
        parsed.sort((x, y) => x[0] - y[0]);
        for (let i = 1; i < parsed.length; i++) {
            const prev = parsed[i - 1];
            const cur = parsed[i];
            if (prev && cur && cur[0] < prev[1]) return 'overlap';
        }
    }
    return null;
}

/** Moves the routing method at index by delta (-1 up, 1 down). */
export function moveMethod<T>(chain: T[], index: number, delta: -1 | 1): T[] {
    const to = index + delta;
    if (to < 0 || to >= chain.length) return chain;
    const out = [...chain];
    const a = out[index] as T;
    out[index] = out[to] as T;
    out[to] = a;
    return out;
}
