/**
 * The provider panel (Müşterilerim / My customers): the pure rules of its
 * screens — the report ranges, the forms' requests and the figures the
 * tables and charts show. Unit-tested.
 */
import type { Schemas } from '@/lib/types';

export type UsageGroupBy = Schemas['PartnerUsageGroupBy'];
export type PartnerMessageStatus = Schemas['PartnerMessageStatus'];
export type MetaCost = Schemas['PartnerMetaCost'];
export type UsageMessages = Schemas['PartnerUsageMessages'];

export const GROUP_BYS = ['day', 'week', 'month'] as const;
export const CUSTOMER_STATUSES = ['active', 'suspended'] as const;
export const MESSAGE_STATUSES = [
    'queued',
    'accepted',
    'sent',
    'delivered',
    'read',
    'failed',
    'unknown',
] as const;

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date (YYYY-MM-DD) in a time zone (UTC when unknown). */
export function todayIn(
    timeZone: string | null | undefined,
    now = new Date(),
): string {
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: timeZone || 'UTC',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(now);
    } catch {
        return now.toISOString().slice(0, 10);
    }
}

/** The first day of a date's month. */
export function monthStart(ymd: string): string {
    return `${ymd.slice(0, 7)}-01`;
}

/** A date moved by days (calendar arithmetic, no time zone). */
export function addDays(ymd: string, days: number): string {
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/** The usage page's presets: the last 7/30/90 days or this month. */
export const USAGE_PRESETS = ['7', '30', '90', 'month'] as const;
export type UsagePreset = (typeof USAGE_PRESETS)[number];

export type UsageRange = { from: string; to: string; groupBy: UsageGroupBy };

/**
 * The usage page's range from its URL: explicit from/to win over a preset
 * (the last 30 days without either); to never before from, at most 366
 * days; group_by day, week or month (week beyond 92 days, month beyond a
 * year of days by default).
 */
export function usageRange(
    sp: Record<string, string | undefined>,
    today: string,
): UsageRange & { preset: UsagePreset | null } {
    let from: string;
    let to = sp.to && YMD.test(sp.to) ? sp.to : today;
    let preset: UsagePreset | null = null;
    if (sp.from && YMD.test(sp.from)) {
        from = sp.from;
    } else {
        preset = (USAGE_PRESETS as readonly string[]).includes(sp.range ?? '')
            ? (sp.range as UsagePreset)
            : '30';
        if (!sp.to) to = today;
        from =
            preset === 'month'
                ? monthStart(to)
                : addDays(to, -(Number(preset) - 1));
    }
    if (from > to) [from, to] = [to, from];
    if (daysBetween(from, to) > 366) from = addDays(to, -366);
    const days = daysBetween(from, to) + 1;
    const groupBy: UsageGroupBy = (GROUP_BYS as readonly string[]).includes(
        sp.group_by ?? '',
    )
        ? (sp.group_by as UsageGroupBy)
        : days > 92
          ? 'month'
          : days > 31
            ? 'week'
            : 'day';
    return { from, to, groupBy, preset };
}

export function daysBetween(from: string, to: string): number {
    return Math.round(
        (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
            86_400_000,
    );
}

/** The query of GET /partner/usage for a range and the list filters. */
export function usageQuery(
    r: UsageRange,
    filters: {
        q?: string;
        status?: string;
        cursor?: string;
        limit?: number;
    } = {},
): string {
    const q = new URLSearchParams({
        from: r.from,
        to: r.to,
        group_by: r.groupBy,
    });
    const text = (filters.q ?? '').trim().slice(0, 100);
    if (text) q.set('q', text);
    if ((CUSTOMER_STATUSES as readonly string[]).includes(filters.status ?? ''))
        q.set('status', filters.status!);
    if (filters.cursor) q.set('cursor', filters.cursor);
    if (filters.limit) q.set('limit', String(filters.limit));
    return q.toString();
}

// ── Figures ─────────────────────────────────────────────────────────────

/** Delivered or read share of the sends Meta reported on (0–1), or null. */
export function deliveryRate(m: UsageMessages): number | null {
    const reported = m.sent + m.delivered + m.read + m.failed;
    return reported > 0 ? (m.delivered + m.read) / reported : null;
}

/** Meta's estimated cost as text: one amount per currency ("—" without). */
export function formatCost(c: MetaCost, locale: string): string {
    if (c.amounts.length === 0) return '—';
    return c.amounts
        .map((a) => {
            const v = Number(a.amount);
            try {
                return new Intl.NumberFormat(locale, {
                    style: 'currency',
                    currency: a.currency,
                    minimumFractionDigits: 2,
                    maximumFractionDigits: v !== 0 && Math.abs(v) < 1 ? 4 : 2,
                }).format(v);
            } catch {
                return `${v.toFixed(2)} ${a.currency}`;
            }
        })
        .join(' + ');
}

/** The chart's rows: one per period with every status and credit count. */
export function chartRows(periods: Schemas['PartnerUsagePeriod'][]) {
    return periods.map((p) => ({
        period: p.period,
        delivered: p.messages.delivered + p.messages.read,
        sent: p.messages.sent + p.messages.queued + p.messages.unknown,
        failed: p.messages.failed,
        consumed: p.credits.consumed,
        released: p.credits.released,
        granted: p.credits.granted,
    }));
}

/** The label of what a send did to the credits; unlimited ones took none. */
export function creditStateKey(
    c: Schemas['PartnerMessage']['credits'],
): Schemas['PartnerMessageCreditState'] | 'unlimited' | 'uncounted' {
    if (!c.unlimited) return c.state;
    return c.state === 'released' ? 'uncounted' : 'unlimited';
}

/** A balance's health for the list: none left, below the threshold, or ok. */
export function balanceTone(
    b: { available: number; expiring_soon?: number },
    threshold: number | null | undefined,
): 'empty' | 'low' | 'ok' {
    if (b.available <= 0) return 'empty';
    if (threshold != null && b.available < threshold) return 'low';
    return 'ok';
}

/** A send's status as a badge tone. */
export function statusTone(
    s: PartnerMessageStatus,
): 'success' | 'info' | 'muted' | 'destructive' | 'warning' {
    switch (s) {
        case 'delivered':
        case 'read':
            return 'success';
        case 'sent':
        case 'accepted':
            return 'info';
        case 'failed':
            return 'destructive';
        case 'unknown':
            return 'warning';
        default:
            return 'muted';
    }
}

// ── Forms ───────────────────────────────────────────────────────────────

export type FormError =
    | 'amount'
    | 'amountNonZero'
    | 'expiry'
    | 'expiryPast'
    | 'reason'
    | 'externalId'
    | 'name'
    | 'limit';

/** The end of a chosen expiry day, as an instant (23:59:59 local). */
export function expiryInstant(ymd: string): string {
    return new Date(`${ymd}T23:59:59`).toISOString();
}

/** A grant request from the dialog, or the field at fault. Expiry is required. */
export function grantBody(
    d: { amount: number | null; expires: string; reason: string },
    today: string,
): { body: Schemas['PartnerCreditGrant'] } | { error: FormError } {
    if (!d.amount || !Number.isInteger(d.amount) || d.amount < 1)
        return { error: 'amount' };
    if (!YMD.test(d.expires)) return { error: 'expiry' };
    if (d.expires < today) return { error: 'expiryPast' };
    const reason = d.reason.trim();
    if (!reason) return { error: 'reason' };
    return {
        body: {
            amount: d.amount,
            expires_at: expiryInstant(d.expires),
            reason: reason.slice(0, 500),
        },
    };
}

/** An adjustment from the dialog: a signed amount with a reason; adding
 * credits needs an expiry. */
export function adjustBody(
    d: { amount: number | null; expires: string; reason: string },
    today: string,
): { body: Schemas['PartnerCreditAdjustment'] } | { error: FormError } {
    if (d.amount == null || !Number.isInteger(d.amount))
        return { error: 'amount' };
    if (d.amount === 0) return { error: 'amountNonZero' };
    const reason = d.reason.trim();
    if (!reason) return { error: 'reason' };
    const body: Schemas['PartnerCreditAdjustment'] = {
        amount: d.amount,
        reason: reason.slice(0, 500),
    };
    if (d.amount > 0) {
        if (!YMD.test(d.expires)) return { error: 'expiry' };
        if (d.expires < today) return { error: 'expiryPast' };
        body.expires_at = expiryInstant(d.expires);
    }
    return { body };
}

/** A new customer from the dialog. */
export function customerBody(d: {
    externalId: string;
    name: string;
    displayName: string;
}): { body: Schemas['PartnerCustomerCreate'] } | { error: FormError } {
    const externalId = d.externalId.trim();
    const name = d.name.trim();
    if (!externalId || externalId.length > 128) return { error: 'externalId' };
    if (!name || name.length > 200) return { error: 'name' };
    const body: Schemas['PartnerCustomerCreate'] = {
        external_id: externalId,
        name,
    };
    const display = d.displayName.trim();
    if (display) body.display_name = display.slice(0, 100);
    return { body };
}

/** The profile form's patch: only what changed; an emptied limit is null. */
export function profilePatch(
    c: Pick<
        Schemas['PartnerCustomer'],
        | 'display_name'
        | 'daily_limit'
        | 'credit_low_threshold'
        | 'unlimited_credits'
    >,
    d: {
        displayName: string;
        dailyLimit: number | null;
        threshold: number | null;
        unlimited: boolean;
    },
): Schemas['PartnerCustomerUpdate'] | { error: FormError } {
    const out: Schemas['PartnerCustomerUpdate'] = {};
    const display = d.displayName.trim();
    if (!display || display.length > 100) return { error: 'name' };
    if (display !== c.display_name) out.display_name = display;
    for (const v of [d.dailyLimit, d.threshold]) {
        if (v != null && (!Number.isInteger(v) || v < 1))
            return { error: 'limit' };
    }
    if ((d.dailyLimit ?? null) !== (c.daily_limit ?? null))
        out.daily_limit = d.dailyLimit;
    if ((d.threshold ?? null) !== (c.credit_low_threshold ?? null))
        out.credit_low_threshold = d.threshold;
    if (d.unlimited !== c.unlimited_credits)
        out.unlimited_credits = d.unlimited;
    return out;
}

/** The variables a template's company name can fill ("body.1", "header.name"). */
export function companyNameOptions(t: Schemas['PartnerTemplate']): string[] {
    return [
        ...t.variables.header.map((v) => `header.${v}`),
        ...t.variables.body.map((v) => `body.${v}`),
    ];
}

/** What the tariff dialog saves. */
export type TemplateChange = {
    credits?: number;
    /** The cost is this language's own, not every language's. */
    language?: string;
    variable?: string | null;
};

/**
 * The tariff dialog's change of a template row, only what differs. A row
 * whose cost is its language's own keeps it that way: changing the cost of
 * every language would leave this row as it is and change the others.
 */
export function templateChange(
    t: Pick<
        Schemas['PartnerTemplate'],
        'credits' | 'cost_source' | 'language' | 'company_name'
    >,
    d: { credits: number | null; variable: string | null },
): TemplateChange {
    const out: TemplateChange = {};
    if (d.credits != null && d.credits !== t.credits) {
        out.credits = d.credits;
        if (t.cost_source === 'language') out.language = t.language;
    }
    const mapped =
        t.company_name.source === 'mapped' ? t.company_name.variable : null;
    if (d.variable !== mapped) out.variable = d.variable;
    return out;
}
