'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { useT } from '@/i18n/client';
import { holdActions } from '@/lib/offline';
import { SIGNED_IN } from '@/components/tab-identity';

/** Resolves at the first event of that name; a message says why it waits. */
function until(event: string, id: string, show: () => void): Promise<void> {
    return new Promise((resolve) => {
        show();
        window.addEventListener(
            event,
            () => {
                toast.dismiss(id);
                resolve();
            },
            { once: true },
        );
    });
}

/**
 * Saving without a connection or after signing out in another tab: the
 * server action waits, so the form stays with what was typed instead of
 * being replaced by the error page (lib/offline.ts).
 */
export function OfflineSaves() {
    const t = useT();
    useEffect(() => {
        const send = window.fetch;
        const wrapped = holdActions(send.bind(window), {
            online: () => navigator.onLine,
            untilOnline: () =>
                until('online', 'offline', () =>
                    toast.warning(t('common.offline.title'), {
                        id: 'offline',
                        description: t('common.offline.body'),
                        duration: Infinity,
                    }),
                ),
            untilSignedIn: () =>
                until(SIGNED_IN, 'signed-out', () =>
                    toast.warning(t('common.signedOut.title'), {
                        id: 'signed-out',
                        description: t('common.signedOut.body'),
                        duration: Infinity,
                        action: {
                            label: t('common.signedOut.action'),
                            onClick: (e) => {
                                e.preventDefault();
                                window.open('/login', '_blank', 'noopener');
                            },
                        },
                    }),
                ),
        });
        window.fetch = wrapped;
        return () => {
            if (window.fetch === wrapped) window.fetch = send;
        };
    }, [t]);
    return null;
}
