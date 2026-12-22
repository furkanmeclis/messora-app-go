/**
 * The extension price form's model (spec §5.3–5.5): the admin's price in
 * US dollars and the trial length, validated as the API does. Kept free
 * of React so it is unit tested.
 */

export type PriceModel = 'free' | 'one_time' | 'subscription';

export type PriceDraft = {
    model: PriceModel;
    /** Dollars as typed ("15", "15.50", "15,50"); '' for none. */
    month: string;
    year: string;
    once: string;
    trialDays: string;
};

export type PriceErrors = Partial<
    Record<'month' | 'year' | 'once' | 'trialDays', 'required' | 'invalid'>
>;

type Pricing = {
    model: PriceModel;
    price_month_cents?: number | null;
    price_year_cents?: number | null;
    price_once_cents?: number | null;
};

const DOLLARS = /^[0-9]{1,9}([.,][0-9]{1,2})?$/;

const toDollars = (cents: number | null | undefined) =>
    cents == null ? '' : (cents / 100).toFixed(2);

/** Cents of a typed amount; null for '', NaN when it is not an amount. */
export function centsOf(v: string): number | null {
    const s = v.trim();
    if (!s) return null;
    if (!DOLLARS.test(s)) return Number.NaN;
    return Math.round(Number(s.replace(',', '.')) * 100);
}

/** The form of a stored price. */
export function priceDraftOf(p: Pricing, trialDays: number): PriceDraft {
    return {
        model: p.model,
        month: toDollars(p.price_month_cents),
        year: toDollars(p.price_year_cents),
        once: toDollars(p.price_once_cents),
        trialDays: String(trialDays),
    };
}

/**
 * The form's errors: a subscription needs a monthly price, a one-time
 * extension its price; amounts are non-negative dollars; a trial is 0–60
 * days, none on a free extension.
 */
export function validatePrice(d: PriceDraft): PriceErrors {
    const e: PriceErrors = {};
    const check = (k: 'month' | 'year' | 'once', needed: boolean) => {
        const c = centsOf(d[k]);
        if (Number.isNaN(c)) e[k] = 'invalid';
        else if (needed && (c === null || c <= 0)) e[k] = 'required';
    };
    if (d.model === 'subscription') {
        check('month', true);
        check('year', false);
    }
    if (d.model === 'one_time') check('once', true);
    const days = d.trialDays.trim() === '' ? 0 : Number(d.trialDays);
    if (!Number.isInteger(days) || days < 0 || days > 60) {
        e.trialDays = 'invalid';
    } else if (d.model === 'free' && days > 0) {
        e.trialDays = 'invalid';
    }
    return e;
}

/** The PATCH body of a valid form: the whole price and the trial. */
export function priceBody(d: PriceDraft): {
    pricing: Pricing;
    trial_days: number;
} {
    const trial = d.model === 'free' ? 0 : Number(d.trialDays.trim() || 0);
    switch (d.model) {
        case 'subscription':
            return {
                pricing: {
                    model: d.model,
                    price_month_cents: centsOf(d.month),
                    price_year_cents: centsOf(d.year),
                },
                trial_days: trial,
            };
        case 'one_time':
            return {
                pricing: {
                    model: d.model,
                    price_once_cents: centsOf(d.once),
                },
                trial_days: trial,
            };
        default:
            return { pricing: { model: 'free' }, trial_days: 0 };
    }
}
