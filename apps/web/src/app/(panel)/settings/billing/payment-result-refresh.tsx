'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** While the payment is not confirmed yet the page refreshes itself for a
 * minute. */
export function PaymentResultRefresh({ poll }: { poll: boolean }) {
    const router = useRouter();
    useEffect(() => {
        if (!poll) return;
        let n = 0;
        const id = window.setInterval(() => {
            n += 1;
            if (n > 30) {
                window.clearInterval(id);
                return;
            }
            router.refresh();
        }, 2000);
        return () => window.clearInterval(id);
    }, [poll, router]);
    return null;
}
