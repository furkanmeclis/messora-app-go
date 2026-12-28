/** What tripped a rule: the detail of a spam_protection pause or preview. */
export type ProtectionDetail = Record<string, unknown>;

/** The rules that only warn; every other one is a danger sign. */
const WARNINGS = ['deferred_rate', 'ecosystem_rate'];

/**
 * How serious a stop is. A stop whose reason is not known counts as a
 * danger: going on after it asks for a confirmation.
 */
export function stopSeverity(
    detail: ProtectionDetail | null | undefined,
): 'danger' | 'warning' {
    return WARNINGS.includes(String(detail?.rule ?? '')) ? 'warning' : 'danger';
}

const RULES = [
    'error_131048',
    'account_restriction',
    'deferred_rate',
    'ecosystem_rate',
    'opt_out_rate',
    'number_quality',
    'template_quality',
    'template_paused',
] as const;
export type ProtectionRule = (typeof RULES)[number];

export function protectionRule(
    detail: ProtectionDetail | null | undefined,
): ProtectionRule | null {
    return RULES.find((r) => r === detail?.rule) ?? null;
}

/**
 * Which sentence says why: a rate over the latest people or over everybody
 * since the campaign started, a quality that is low or one that fell.
 */
export function ruleMessage(
    detail: ProtectionDetail | null | undefined,
):
    | ProtectionRule
    | 'deferred_rate_all'
    | 'opt_out_rate_all'
    | 'number_quality_fell'
    | 'template_quality_fell'
    | null {
    const rule = protectionRule(detail);
    if (
        (rule === 'deferred_rate' || rule === 'opt_out_rate') &&
        detail?.scope === 'campaign'
    )
        return `${rule}_all`;
    if (
        (rule === 'number_quality' || rule === 'template_quality') &&
        detail?.from
    )
        return `${rule}_fell`;
    return rule;
}

const STEP = { hour: 3_600_000, day: 86_400_000 };
/** More bars than this say nothing; then only the hours with events show. */
const MAX_BARS = 24 * 7;

/** The timeline with the quiet hours (or days) in between as zeros. */
export function fillTimeline<T extends { at: string }>(
    points: T[],
    unit: 'hour' | 'day',
    empty: Omit<T, 'at'>,
): T[] {
    if (points.length < 2) return points;
    const step = STEP[unit];
    const first = Date.parse(points[0]!.at);
    const last = Date.parse(points.at(-1)!.at);
    if ((last - first) / step >= MAX_BARS) return points;
    const out: T[] = [];
    for (const p of points) {
        const at = Date.parse(p.at);
        while (out.length > 0) {
            const next = Date.parse(out.at(-1)!.at) + step;
            if (next >= at) break;
            out.push({ ...empty, at: new Date(next).toISOString() } as T);
        }
        out.push(p);
    }
    return out;
}
