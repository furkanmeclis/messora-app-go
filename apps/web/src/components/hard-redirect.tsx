'use client';

import { useEffect } from 'react';

/**
 * Loads another page of the same layout anew. A layout cannot redirect()
 * there: when the browser only refreshes its data (a saved setting, a live
 * event) the layout it already shows is dropped and the screen stays empty.
 */
export function HardRedirect({ to }: { to: string }) {
    useEffect(() => {
        window.location.replace(to);
    }, [to]);
    return null;
}
