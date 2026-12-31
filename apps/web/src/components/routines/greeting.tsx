'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { notify } from '@/components/notify';
import { OraLogo } from '@/components/ora/ora-icon';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { cameBack } from '@/lib/routines';
import type { Schemas } from '@/lib/types';
import { setPersonalAction } from './actions';

type Item = Schemas['AssistantGreetingItem'];

const KINDS = ['question', 'approval', 'file'];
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
export function OraGreeting({ userId }: { userId: string }) {
    const t = useT();
    const [items, setItems] = useState<Item[]>([]);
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
                .then((r) => r.json() as Promise<{ data?: { items?: Item[] } }>)
                .then(({ data }) => {
                    const open = (data?.items ?? []).filter((x) =>
                        KINDS.includes(x.kind),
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
    return (
        <section
            aria-label={t('routines.greeting.title')}
            role="status"
            data-testid="ora-greeting"
            className="fixed bottom-4 left-4 z-30 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border bg-popover p-3 text-popover-foreground shadow-xl"
        >
            <header className="flex items-center gap-2">
                <OraLogo className="size-5" />
                <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {t('routines.greeting.title')}
                </h2>
                <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    aria-label={t('routines.greeting.close')}
                    onClick={close}
                >
                    <X />
                </Button>
            </header>
            <ul className="mt-2 space-y-1">
                {items.map((x) => (
                    <li key={x.kind}>
                        <Link
                            href={x.link}
                            onClick={close}
                            className="block rounded-lg px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            {t(`routines.greeting.${x.kind}` as MessageKey, {
                                count: x.count,
                            })}
                        </Link>
                    </li>
                ))}
            </ul>
            <Button
                size="sm"
                variant="link"
                className="mt-1 h-auto px-2 py-1 text-xs text-muted-foreground"
                onClick={async () => {
                    if (
                        notify(
                            await setPersonalAction(
                                { greeting: false },
                                'routines.greeting.offDone',
                            ),
                        )
                    )
                        close();
                }}
            >
                {t('routines.greeting.off')}
            </Button>
        </section>
    );
}
