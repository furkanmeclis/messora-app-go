/*
 * The panel's side of card payments (Phase 18 P1): PayTR's payment page is
 * framed only on the billing pages, and PayTR may open the return pages
 * inside that frame.
 */

/** PayTR's origin (PAYTR_FRAME_ORIGIN overrides it for the E2E fake). */
export const PAYTR_ORIGIN = 'https://www.paytr.com';

const BILLING = '/settings/billing';

/** The signed-in result pages of a card payment (English addresses). */
export const PAYMENT_SUCCESS = BILLING + '/payment-success';
export const PAYMENT_FAILED = BILLING + '/payment-failed';

/**
 * The public page PayTR opens inside its payment frame (merchant_ok_url,
 * merchant_fail_url): it only takes the whole window to the result page.
 */
export const PAYMENT_RETURN = '/payment/return';

/** Whether pathname may frame PayTR's payment page. */
export function isBillingPage(pathname: string): boolean {
    return pathname === BILLING || pathname.startsWith(BILLING + '/');
}

/** Whether pathname is the frame-exit page (it may be framed by us). */
export function isPaymentReturnPage(pathname: string): boolean {
    return pathname.replace(/\/$/, '') === PAYMENT_RETURN;
}

/**
 * Where the frame-exit page sends the window: the result page of status
 * with the order and the workspace kept (anything else is dropped).
 */
export function resultPath(params: URLSearchParams): string {
    const failed = params.get('status') !== 'success';
    const q = new URLSearchParams();
    const order = params.get('order') ?? '';
    if (/^[A-Za-z0-9]{1,64}$/.test(order)) q.set('order', order);
    const ws = params.get('workspace') ?? '';
    if (/^[0-9a-f-]{36}$/i.test(ws)) q.set('workspace', ws);
    const s = q.toString();
    return (failed ? PAYMENT_FAILED : PAYMENT_SUCCESS) + (s ? '?' + s : '');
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
