import { intlLocale, isLocale } from '../i18n/config.ts';
import type { Schemas } from './types';

type Store = Schemas['Store'];
type Order = Schemas['StoreOrder'];
type Tone = 'default' | 'secondary' | 'destructive' | 'outline';

/** Is the store being read (the page then follows it)? */
export const isReading = (s: Store) =>
    s.state === 'importing' || s.state === 'syncing';

export const storeTone: Record<Store['state'], Tone> = {
    importing: 'secondary',
    syncing: 'secondary',
    ok: 'default',
    failing: 'destructive',
    paused: 'outline',
};

export const syncTone: Record<Schemas['StoreSync']['state'], Tone> = {
    waiting: 'outline',
    running: 'secondary',
    ok: 'default',
    failing: 'destructive',
};

/** The colour an order's status has in a list: a problem, done or under way. */
export function orderTone(status: Order['status']): Tone {
    switch (status) {
        case 'cancelled':
        case 'failed':
            return 'destructive';
        case 'shipped':
        case 'delivered':
        case 'completed':
            return 'default';
        case 'other':
        case 'refunded':
            return 'outline';
        default:
            return 'secondary';
    }
}

/** The latest time any part of the store was read. */
export function lastRead(s: Store): string | null {
    return s.syncs.reduce<string | null>(
        (last, y) =>
            y.last_success_at && (!last || y.last_success_at > last)
                ? y.last_success_at
                : last,
        null,
    );
}

/** The error to explain: the connection's own, else a run's. */
export function storeError(s: Store): { code: string; message: string } | null {
    if (s.connection_error) return { code: s.connection_error, message: '' };
    const y = s.syncs.find((x) => x.state === 'failing');
    return y ? { code: y.error_code, message: y.error_message } : null;
}

/**
 * An exact decimal ("549.9") as money of the store's currency; the bare
 * number when the store did not tell one. '' stays ''.
 */
export function storeMoney(
    value: string,
    currency: string,
    locale: string,
): string {
    if (!/^-?\d+(\.\d+)?$/.test(value)) return value;
    const l = isLocale(locale) ? intlLocale(locale) : 'en-GB';
    // Intl reads a decimal string exactly; the types only allow literals.
    const exact = value as unknown as number;
    try {
        return new Intl.NumberFormat(
            l,
            currency
                ? {
                      style: 'currency',
                      currency,
                      currencyDisplay: 'narrowSymbol',
                  }
                : { minimumFractionDigits: 2 },
        ).format(exact);
    } catch {
        return `${value} ${currency}`;
    }
}

/** A link from a store: only http and https are followed. */
export const webLink = (url: string) =>
    /^https?:\/\//i.test(url) ? url : undefined;
