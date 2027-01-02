'use client';

import { useEffect, useRef, useState } from 'react';
import { notify } from '@/components/notify';
import { cameBack } from '@/lib/routines';
import { setPersonalAction } from './actions';
import { GreetingCard, knownKind, type GreetingItem } from './greeting-card';

/** When the member was last here, for every tab of this browser. */
const LAST = 'ora:last-here';

function lastHere(user: string): number | null {
    try {
        const n = Number(localStorage.getItem(`${LAST}:${user}`));
        return Number.isFinite(n) && n > 0 ? n : null;
    } catch {
        return null;
    }
}

/**
 * Ora's greeting: when the member comes back after half an hour, a small card
 * names what is open for them. It takes no focus and says nothing when
 * nothing is open; the server names each thing once a day.
 */
export function OraGreeting({
    userId,
    name,
}: {
    userId: string;
    name: string;
}) {
    const [items, setItems] = useState<GreetingItem[]>([]);
    const asking = useRef(false);
    useEffect(() => {
        let saved = 0;
        const here = () => {
            if (document.visibilityState !== 'visible') return;
            const now = Date.now();
            // Once a minute is enough to know.
            if (now - saved < 60_000) return;
            const back = cameBack(lastHere(userId), now);
            saved = now;
            try {
                localStorage.setItem(`${LAST}:${userId}`, String(now));
            } catch {
                // A browser without storage gets no greeting.
            }
            if (!back || asking.current) return;
            asking.current = true;
            fetch('/bff/assistant-greeting', { method: 'POST' })
                .then(
                    (r) =>
                        r.json() as Promise<{
                            data?: { items?: GreetingItem[] };
                        }>,
                )
                .then(({ data }) => {
                    const open = (data?.items ?? []).filter((x) =>
                        knownKind(x.kind),
                    );
                    if (open.length > 0) setItems(open);
                })
                .catch(() => {})
                .finally(() => {
                    asking.current = false;
                });
        };
        here();
        const events = ['pointerdown', 'keydown', 'focus'] as const;
        for (const e of events) window.addEventListener(e, here);
        document.addEventListener('visibilitychange', here);
        return () => {
            for (const e of events) window.removeEventListener(e, here);
            document.removeEventListener('visibilitychange', here);
        };
    }, [userId]);
    if (items.length === 0) return null;
    const close = () => setItems([]);
    const off = async () => {
        if (
            notify(
                await setPersonalAction(
                    { greeting: false },
                    'routines.greeting.offDone',
                ),
            )
        )
            close();
    };
    return (
        <GreetingCard name={name} items={items} onClose={close} onOff={off} />
    );
}
