'use client';

import { useEffect } from 'react';
import { resultPath } from '@/lib/paytr';

/** Takes the top window (same origin) to the payment's result page. */
export function ReturnRedirect() {
    useEffect(() => {
        const target = resultPath(new URLSearchParams(window.location.search));
        const top = window.top ?? window;
        top.location.replace(target);
    }, []);
    return (
        <p
            className="p-6 text-center text-sm text-muted-foreground"
            data-testid="payment-return"
        >
            …
        </p>
    );
}
