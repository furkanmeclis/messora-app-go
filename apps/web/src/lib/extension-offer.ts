/**
 * What the Market and the plan page show of an extension's offer to the
 * workspace (docs/BILLING.md "Extensions"): the badge, which buttons a
 * member gets, a package's running subtotal and the source of a right.
 * Prices come from the API in the workspace's billing currency (TL for a
 * company in Türkiye). Pure: unit-tested.
 */
import { formatPrice } from './plan.ts';

export type OfferPrice = {
    model: 'one_time' | 'subscription';
    currency: string;
    month?: string;
    year?: string;
    once?: string;
};

export type OfferRight = {
    source: 'purchase' | 'trial' | 'admin' | 'promo' | 'referral' | 'grace';
    state: 'active' | 'pending';
    model: 'subscription' | 'one_time' | null;
    ends_at: string | null;
    cancel_at_period_end: boolean;
    price?: string;
    currency?: string;
};

export type Offer = {
    state: 'included' | 'purchasable' | 'hidden' | 'owned';
    included_in: string[];
    price?: OfferPrice;
    trial_days?: number;
    trial_available?: boolean;
    right?: OfferRight;
};

/** The badge of a catalogue card and the package page. */
export type OfferBadge =
    | { kind: 'free' }
    | { kind: 'included' }
    | { kind: 'owned' }
    | { kind: 'purchasable'; price: OfferPrice | null }
    | { kind: 'upgrade' };

/**
 * The badge of an extension: free (costs nothing anywhere), included in
 * the plan, owned (a right), purchasable with its price, or "on a higher
 * plan" (hidden).
 */
export function offerBadge(free: boolean, o: Offer): OfferBadge {
    switch (o.state) {
        case 'hidden':
            return { kind: 'upgrade' };
        case 'owned':
            return { kind: 'owned' };
        case 'purchasable':
            return needsHigherPlan(o)
                ? { kind: 'upgrade' }
                : { kind: 'purchasable', price: o.price ?? null };
        default:
            return free ? { kind: 'free' } : { kind: 'included' };
    }
}

/** Whether only another plan gives the extension: the plan does not offer
 * it, or sells it without a price while other plans include it. */
export function needsHigherPlan(o: Offer): boolean {
    if (o.state === 'hidden') return true;
    return (
        o.state === 'purchasable' &&
        !o.price &&
        trialOffer(o) === null &&
        o.included_in.length > 0
    );
}

/** The trial a member can start now (days), or null. */
export function trialOffer(o: Offer): number | null {
    return o.trial_available && o.trial_days ? o.trial_days : null;
}

/** Whether the workspace can buy the extension now: sold on the plan with
 * a price, and no purchase bought or waiting (a trial does not stop it). */
export function canBuy(o: Offer): boolean {
    if (o.state !== 'purchasable' && o.state !== 'owned') return false;
    if (!o.price) return false;
    const r = o.right;
    if (!r) return true;
    if (r.source === 'purchase') return false;
    return r.ends_at !== null;
}

/** The purchase panel's checked rows at first: the page's own extension
 * (mainKey) when it can be bought, never the package's other members
 * (the member picks those). */
export function defaultSelection(
    mainKey: string,
    buyable: readonly { key: string }[],
): Set<string> {
    return new Set(buyable.some((r) => r.key === mainKey) ? [mainKey] : []);
}

/** Whether a bought subscription renews and can be cancelled at the
 * period's end. */
export function canCancel(o: Offer): boolean {
    const r = o.right;
    return (
        !!r &&
        r.source === 'purchase' &&
        r.state === 'active' &&
        r.model === 'subscription' &&
        r.ends_at !== null &&
        !r.cancel_at_period_end
    );
}

/** Whether a cancelled bought subscription can be resumed. */
export function canResume(o: Offer): boolean {
    const r = o.right;
    return (
        !!r &&
        r.source === 'purchase' &&
        r.state === 'active' &&
        r.cancel_at_period_end
    );
}

const cents = (amount: string | undefined): number | null => {
    if (amount === undefined) return null;
    const m = /^(-?)(\d+)\.(\d{2})$/.exec(amount);
    if (!m) return null;
    const v = Number(m[2]) * 100 + Number(m[3]);
    return m[1] ? -v : v;
};

const amount = (c: number): string =>
    `${Math.trunc(c / 100)}.${String(Math.abs(c) % 100).padStart(2, '0')}`;

export type Subtotal = {
    currency: string | null;
    /** The monthly total of the subscriptions (null: none). */
    month: string | null;
    /** The one-time total (null: none). */
    once: string | null;
};

/**
 * The running subtotal of the package members checked: monthly prices of
 * subscriptions and one-time prices, apart. Members without a price add
 * nothing. All prices of one workspace share its currency.
 */
export function subtotal(
    prices: readonly (OfferPrice | undefined)[],
): Subtotal {
    let month: number | null = null;
    let once: number | null = null;
    let currency: string | null = null;
    for (const p of prices) {
        if (!p) continue;
        currency ??= p.currency;
        if (p.model === 'subscription') {
            const c = cents(p.month);
            if (c !== null) month = (month ?? 0) + c;
        } else {
            const c = cents(p.once);
            if (c !== null) once = (once ?? 0) + c;
        }
    }
    return {
        currency,
        month: month === null ? null : amount(month),
        once: once === null ? null : amount(once),
    };
}

/** A price in its currency for locale (the plan page's formatter). */
export function money(
    value: string | null | undefined,
    currency: string | null | undefined,
    locale: string,
): string | null {
    if (!currency) return null;
    return formatPrice(value, currency, locale);
}

/** The amount a badge shows: the monthly price of a subscription, the
 * price of a one-time extension. per tells which. */
export function headlinePrice(
    p: OfferPrice | null | undefined,
    locale: string,
): { text: string; per: 'month' | 'once' } | null {
    if (!p) return null;
    const per = p.model === 'subscription' ? 'month' : 'once';
    const text = money(per === 'month' ? p.month : p.once, p.currency, locale);
    return text ? { text, per } : null;
}

/**
 * Where an installed extension comes from on the plan page: a right's
 * source, else the plan (included or free).
 */
export function rightSource(
    o: Offer | undefined,
): OfferRight['source'] | 'plan' {
    return o?.right?.source ?? 'plan';
}
