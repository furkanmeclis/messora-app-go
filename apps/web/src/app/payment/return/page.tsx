import type { Metadata } from 'next';
import { ReturnRedirect } from './return-redirect';

export const metadata: Metadata = {
    title: 'Messora',
    robots: { index: false },
};

/**
 * PayTR's return address (merchant_ok_url, merchant_fail_url): PayTR opens
 * it inside its payment frame on the billing page. It shows nothing of the
 * payment and only takes the whole window to the signed-in result page,
 * where the session cookie is sent again.
 */
export default function PaymentReturn() {
    return <ReturnRedirect />;
}
