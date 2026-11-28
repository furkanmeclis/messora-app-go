/*
 * The panel's side of card payments (Phase 18 P1): PayTR's payment page is
 * framed only on the billing pages, and PayTR may open the return pages
 * inside that frame.
 */

/** PayTR's origin (PAYTR_FRAME_ORIGIN overrides it for the E2E fake). */
export const PAYTR_ORIGIN = 'https://www.paytr.com';

const BILLING = '/settings/billing';

/** The return pages of a card payment (English addresses). */
export const PAYMENT_SUCCESS = BILLING + '/payment-success';
export const PAYMENT_FAILED = BILLING + '/payment-failed';

/** Whether pathname may frame PayTR's payment page. */
export function isBillingPage(pathname: string): boolean {
    return pathname === BILLING || pathname.startsWith(BILLING + '/');
}

/** Whether pathname is a return page (PayTR may load it in its frame). */
export function isPaymentReturnPage(pathname: string): boolean {
    const p = pathname.replace(/\/$/, '');
    return p === PAYMENT_SUCCESS || p === PAYMENT_FAILED;
}

/**
 * The frame origin of the policy: a plain http(s) origin only, otherwise
 * PayTR's own.
 */
export function paytrFrameOrigin(configured: string | undefined): string {
    if (!configured) return PAYTR_ORIGIN;
    try {
        const u = new URL(configured);
        if (
            (u.protocol === 'https:' || u.protocol === 'http:') &&
            u.origin === configured.replace(/\/$/, '')
        ) {
            return u.origin;
        }
    } catch {
        // fall through
    }
    return PAYTR_ORIGIN;
}
