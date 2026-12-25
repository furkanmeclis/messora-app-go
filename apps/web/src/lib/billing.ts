/**
 * Billing helpers shared by the workspace panel and the platform admin
 * panel (docs/BILLING.md). Pure functions: unit-tested.
 *
 * Amounts travel as decimal strings with two decimals ("82.80") next to a
 * currency: USD, or TRY on documents and payments of before the changeover.
 * Every computation here works in integer minor units (cents, kuruş) and
 * rounds half up, the same rule as the API.
 */

import { intlLocale, isLocale } from '../i18n/config.ts';

/** Minor units of a decimal string ("82.80", "69"; "1.234,56" is not one). */
export function toMinor(amount: string | null | undefined): number | null {
    if (amount === null || amount === undefined) return null;
    const s = amount.trim().replace(',', '.');
    if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
    const neg = s.startsWith('-');
    const [whole, frac = ''] = s.replace('-', '').split('.');
    const k = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
    return neg ? -k : k;
}

/** The decimal string with two decimals of minor units ("82.80"). */
export function fromMinor(k: number): string {
    const neg = k < 0;
    const a = Math.abs(Math.round(k));
    const s = `${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`;
    return neg ? `-${s}` : s;
}

export type Currency = 'USD' | 'TRY';

/** What is sold is priced in US dollars. */
export const PRICE_CURRENCY: Currency = 'USD';

/** n / d rounded half up (away from zero for a negative n). */
function divRound(n: number, d: number): number {
    const q = Math.floor((2 * Math.abs(n) + d) / (2 * d));
    return n < 0 ? -q : q;
}

/**
 * Net, tax and total in minor units of a price at a percentage: the tax is
 * added to the price, or contained in it when prices include it.
 */
export function withTax(
    price: string,
    tax: { rate_percent: string; included: boolean },
): { net: number; tax: number; total: number } | null {
    const p = toMinor(price);
    const bp = Math.round(Number(tax.rate_percent) * 100);
    if (p === null || !Number.isFinite(bp)) return null;
    if (tax.included) {
        const net = divRound(p * 10_000, 10_000 + bp);
        return { net, tax: p - net, total: p };
    }
    const t = divRound(p * bp, 10_000);
    return { net: p, tax: t, total: p + t };
}

/** Whether a tax applies at all (service exports have a 0 % rate). */
export function hasTax(tax: { rate_percent: string }): boolean {
    return Number(tax.rate_percent) > 0;
}

/** The value added tax by the name each panel language gives it. */
const VAT_NAME: Record<string, string> = {
    tr: 'KDV',
    en: 'VAT',
    de: 'MwSt.',
    fr: 'TVA',
    it: 'IVA',
    es: 'IVA',
};

/** A tax's name in the reader's language; other taxes keep their own. */
export function taxLabel(name: string, locale: string): string {
    const known = /^(kdv|vat|mwst\.?|ust\.?|tva|iva)$/i.test(name.trim());
    return known ? (VAT_NAME[locale] ?? 'VAT') : name;
}

/** The price of a thousand credits of a pack, in minor units. */
export function perThousandMinor(
    price: string,
    credits: number | string,
): number {
    const n = Number(credits);
    return n > 0 ? Math.round(((toMinor(price) ?? 0) * 1000) / n) : 0;
}

/**
 * Minor units (or a decimal string) as money: "$82.80", and "3.588,00 TL"
 * on documents of before the changeover.
 */
export function formatMoney(
    value: number | string | null | undefined,
    currency: Currency,
    locale = 'tr',
): string {
    const k = typeof value === 'number' ? value : toMinor(value ?? null);
    if (k === null) return '—';
    const intl = isLocale(locale) ? intlLocale(locale) : 'en-GB';
    if (currency === 'TRY') {
        const num = new Intl.NumberFormat(intl, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(k / 100);
        return locale === 'tr' ? `${num} TL` : `TRY ${num}`;
    }
    return new Intl.NumberFormat(intl, {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
    }).format(k / 100);
}

/** An IBAN in groups of four: "TR33 0006 1005 …". */
export function formatIBAN(iban: string): string {
    const s = iban.replace(/\s+/g, '').toUpperCase();
    return s.replace(/(.{4})(?=.)/g, '$1 ');
}

/** The billing page of a workspace. */
export const BILLING_PAGE = '/settings/billing';

/** Billing errors that point the user to the billing page. */
export const BILLING_ERRORS = [
    'SUBSCRIPTION_READ_ONLY',
    'BILLING_PROFILE_REQUIRED',
] as const;

export function isBillingError(code: string | null | undefined): boolean {
    return !!code && (BILLING_ERRORS as readonly string[]).includes(code);
}

/** Whole days from now until iso (negative once passed). */
export function daysUntil(iso: string | null | undefined, now = Date.now()) {
    if (!iso) return null;
    const t = Date.parse(iso);
    if (Number.isNaN(t)) return null;
    return Math.ceil((t - now) / 86_400_000);
}

/**
 * The end of a running trial and the days left (0 on the last moments),
 * from /me tenant.plan or GET /plan; null outside a trial.
 */
export function trialInfo(
    plan:
        | {
              subscription_status?: string | null;
              trial_ends_at?: string | null;
          }
        | null
        | undefined,
    now = Date.now(),
): { until: string; days: number } | null {
    if (plan?.subscription_status !== 'trial' || !plan.trial_ends_at)
        return null;
    const days = daysUntil(plan.trial_ends_at, now);
    return days === null
        ? null
        : { until: plan.trial_ends_at, days: Math.max(0, days) };
}

type BillingMe = {
    subscription_status?: string;
    read_only?: boolean;
    trial_ends_at?: string | null;
    grace_ends_at?: string | null;
    subscription_ends_at?: string | null;
    trial_pausing_extensions?: string[];
    trial_pausing_extension_names?: Record<string, Record<string, string>>;
};

/**
 * The names, in locale, of the extensions the plan chosen in the trial
 * pauses (else the English name, else the key), sorted.
 */
export function trialPausingNames(
    plan: BillingMe | null | undefined,
    locale: string,
): string[] {
    const names = plan?.trial_pausing_extension_names ?? {};
    return (plan?.trial_pausing_extensions ?? [])
        .map((k) => names[k]?.[locale] || names[k]?.en || k)
        .sort((a, b) => a.localeCompare(b, locale));
}

/** Which billing banner the panel shows (most urgent first), or null. */
export function billingBanner(
    plan: BillingMe | null | undefined,
    now = Date.now(),
):
    | { kind: 'read_only' }
    | { kind: 'past_due'; until: string | null }
    | { kind: 'ending'; until: string }
    | { kind: 'trial'; until: string; days: number }
    | null {
    if (!plan) return null;
    if (plan.read_only) return { kind: 'read_only' };
    if (plan.subscription_ends_at) {
        // Cancelled: a reminder in the last week, also through the grace days.
        const d = daysUntil(plan.subscription_ends_at, now);
        return d !== null && d <= 7
            ? { kind: 'ending', until: plan.subscription_ends_at }
            : null;
    }
    if (plan.subscription_status === 'past_due') {
        return { kind: 'past_due', until: plan.grace_ends_at ?? null };
    }
    if (plan.subscription_status === 'trial' && plan.trial_ends_at) {
        const d = daysUntil(plan.trial_ends_at, now);
        if (d !== null && d >= 0 && d <= 3) {
            return { kind: 'trial', until: plan.trial_ends_at, days: d };
        }
    }
    return null;
}
