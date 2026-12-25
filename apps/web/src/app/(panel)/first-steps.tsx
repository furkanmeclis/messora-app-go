'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import {
    firstStepsCookie,
    type FirstStepKey,
    type FirstStepsState,
} from '@/lib/first-steps';
import { cn } from '@/lib/utils';

/** Where a finished step leads: to look at it or put it right. */
const DONE_HREF: Record<FirstStepKey, string> = {
    number: '/settings/phone-numbers',
    message: '/inbox',
    contacts: '/contacts',
    team: '/settings/team',
    campaign: '/campaigns',
};

/**
 * What a new company does first, in order: the next step has the button,
 * the rest are links. It leaves by itself when all is done, or when the
 * person hides it on this device.
 */
export function FirstSteps({
    state,
    tenantId,
}: {
    state: FirstStepsState;
    tenantId: string;
}) {
    const t = useT();
    const [hidden, setHidden] = useState(false);
    if (hidden) return null;
    const done = state.steps.filter((s) => s.done).length;
    const next = state.steps.find((s) => !s.done)?.key;
    const hide = () => {
        document.cookie = `${firstStepsCookie(tenantId)}=1; path=/; max-age=31536000; samesite=lax`;
        setHidden(true);
    };
    return (
        <section
            aria-labelledby="first-steps-title"
            className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
            data-testid="first-steps"
        >
            <div className="flex min-h-13 items-center gap-3 border-b px-4">
                <h2 id="first-steps-title" className="font-medium">
                    {t('overview.home.start.title')}
                </h2>
                <span className="text-sm text-muted-foreground tabular-nums">
                    {t('overview.home.start.progress', {
                        done,
                        total: state.steps.length,
                    })}
                </span>
                {!state.empty && (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="ml-auto"
                        onClick={hide}
                    >
                        {t('overview.home.start.hide')}
                    </Button>
                )}
            </div>
            <ol className="divide-y">
                {state.steps.map((s, i) => {
                    const current = s.key === next;
                    return (
                        <li
                            key={s.key}
                            className="relative flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 has-[a:hover]:bg-muted/40"
                            data-testid={`first-step-${s.key}`}
                            data-done={s.done}
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    'flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium tabular-nums',
                                    s.done &&
                                        'border-transparent bg-success/15 text-success',
                                    current &&
                                        'border-transparent bg-primary text-primary-foreground',
                                )}
                            >
                                {s.done ? <Check className="size-4" /> : i + 1}
                            </span>
                            <div
                                className={cn(
                                    'min-w-0 flex-1',
                                    // On a phone its button goes below.
                                    current &&
                                        'max-sm:basis-[calc(100%-2.75rem)]',
                                )}
                            >
                                <p
                                    className={cn(
                                        'font-medium',
                                        s.done && 'text-muted-foreground',
                                    )}
                                >
                                    {s.done ? (
                                        <Link
                                            href={DONE_HREF[s.key]}
                                            className="after:absolute after:inset-0"
                                        >
                                            {t(
                                                `overview.home.start.steps.${s.key}.title`,
                                            )}
                                        </Link>
                                    ) : (
                                        t(
                                            `overview.home.start.steps.${s.key}.title`,
                                        )
                                    )}
                                    {s.done && (
                                        <span className="sr-only">
                                            {' '}
                                            ({t('overview.home.start.done')})
                                        </span>
                                    )}
                                </p>
                                {current && (
                                    <p className="text-sm text-muted-foreground">
                                        {t(
                                            `overview.home.start.steps.${s.key}.hint`,
                                            { phone: state.phone },
                                        )}
                                    </p>
                                )}
                            </div>
                            {!s.done && (
                                <Button
                                    asChild
                                    size="sm"
                                    variant={current ? 'default' : 'ghost'}
                                    className={cn(current && 'max-sm:ml-11')}
                                >
                                    <Link
                                        href={s.href}
                                        className="after:absolute after:inset-0"
                                    >
                                        {t(
                                            `overview.home.start.steps.${s.key}.action`,
                                        )}
                                    </Link>
                                </Button>
                            )}
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
