'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';

const KEY = 'messora_carried_toast';

/** Keeps a message for the page that a full load opens next. */
export function carryToast(title: string, description: string) {
    try {
        sessionStorage.setItem(KEY, JSON.stringify({ title, description }));
    } catch {
        // Without storage the message ends with this page.
    }
}

/** Shows the message the page before the load left behind, once. */
export function CarriedToast() {
    useEffect(() => {
        try {
            const kept = sessionStorage.getItem(KEY);
            if (!kept) return;
            sessionStorage.removeItem(KEY);
            const { title, description } = JSON.parse(kept) as {
                title: string;
                description: string;
            };
            toast.success(title, { description });
        } catch {
            // Nothing to show.
        }
    }, []);
    return null;
}
