'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    BookUser,
    Check,
    ChevronDown,
    Clock,
    Info,
    Loader2,
    MessagesSquare,
    MinusCircle,
    type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import type { MessageKey } from '@/i18n/translate';
import {
    contactsText,
    historyState,
    historyText,
    pollPlan,
    type HistoryState,
} from '@/lib/coexistence';
import type { PhoneNumber } from '@/lib/types';
import { cn } from '@/lib/utils';

const ICON: Record<HistoryState, LucideIcon> = {
    waiting: Clock,
    nothing: MinusCircle,
    pending: Clock,
    running: Loader2,
    done: Check,
    declined: MinusCircle,
    transferred_earlier: Check,
    requested_elsewhere: MinusCircle,
    failed: MinusCircle,
};

const HINTS = new Set<HistoryState>([
    'running',
    'nothing',
    'declined',
    'failed',
]);

/** The numbers that are also used in the WhatsApp Business app: what came
 * from the phone, and what to know about using both. now is the time of the
 * page's data. */
export function PhoneAppNumbers({
    numbers,
    now,
}: {
    numbers: PhoneNumber[];
    now: number;
}) {
    const router = useRouter();
    const plan = pollPlan(numbers, now);
    const { every = 0, times = 0, key = '' } = plan ?? {};
    useEffect(() => {
        if (!every) return;
        let n = 0;
        const id = window.setInterval(() => {
            if (document.hidden) return;
            n += 1;
            if (n > times) window.clearInterval(id);
            else router.refresh();
        }, every);
        return () => window.clearInterval(id);
    }, [every, times, key, router]);

    return (
        <div className="space-y-4">
            <ul className="space-y-3">
                {numbers.map((n) => (
                    <PhoneAppNumber key={n.id} n={n} now={now} />
                ))}
            </ul>
            <PhoneAppHelp />
        </div>
    );
}

function PhoneAppNumber({ n, now }: { n: PhoneNumber; now: number }) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const state = historyState(n, now);
    const history = historyText(t, n, now);
    const contacts = contactsText(t, n);
    const asked = n.coexistence_sync?.contacts;
    const progress = n.history_import?.progress ?? 0;
    const { messages = 0, contacts: added = 0 } = n.history_import ?? {};
    const elsewhere =
        state === 'requested_elsewhere' || asked === 'requested_elsewhere';
    return (
        <li
            className="space-y-3 rounded-lg border p-3 sm:p-4"
            data-testid="phone-app-number"
        >
            <div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium tabular-nums">
                        {n.display_phone_number}
                    </span>
                    {n.verified_name && (
                        <span className="text-sm text-muted-foreground">
                            {n.verified_name}
                        </span>
                    )}
                    <Badge variant="outline">
                        {t('channels.numbers.coexistence')}
                    </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                    {t('channels.phoneApp.limit', {
                        mps: n.throughput_cap_mps ?? 20,
                    })}
                </p>
            </div>
            {(contacts || state) && (
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    {contacts && (
                        <Transfer
                            icon={BookUser}
                            label={t('channels.phoneApp.contacts')}
                            testId="phone-app-contacts"
                        >
                            {contacts}
                        </Transfer>
                    )}
                    {state && (
                        <Transfer
                            icon={MessagesSquare}
                            label={t('channels.phoneApp.history')}
                            testId="phone-app-history"
                            state={state}
                        >
                            {history}
                        </Transfer>
                    )}
                </dl>
            )}
            {state === 'running' && (
                <div
                    role="progressbar"
                    aria-label={t('channels.phoneApp.history')}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                    aria-valuetext={history ?? undefined}
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                >
                    <div
                        className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
                        style={{ width: `${progress}%` }}
                    />
                </div>
            )}
            {(messages > 0 || added > 0) && (
                <p className="text-sm tabular-nums">
                    {t('channels.phoneApp.counts', {
                        messages: messages.toLocaleString(locale),
                        contacts: added.toLocaleString(locale),
                    })}
                </p>
            )}
            {state && HINTS.has(state) && (
                <p className="text-sm text-muted-foreground">
                    {t(`channels.phoneApp.historyHints.${state}` as MessageKey)}
                </p>
            )}
            {elsewhere && (
                <p className="text-sm text-muted-foreground">
                    {t('channels.meta.tp.app.elsewhereHint')}
                </p>
            )}
        </li>
    );
}

/** One of the two transfers and where it stands. */
function Transfer({
    icon: Icon,
    label,
    state,
    testId,
    children,
}: {
    icon: LucideIcon;
    label: string;
    state?: HistoryState;
    testId: string;
    children: React.ReactNode;
}) {
    const Mark = state && ICON[state];
    return (
        <div className="flex gap-2" data-testid={testId} data-state={state}>
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
                <dt className="font-medium">{label}</dt>
                <dd className="flex items-start gap-1 text-muted-foreground">
                    {Mark && (
                        <Mark
                            className={cn(
                                'mt-0.5 size-3.5 shrink-0',
                                state === 'running' &&
                                    'animate-spin motion-reduce:animate-none',
                                state === 'done' && 'text-success',
                            )}
                        />
                    )}
                    <span>{children}</span>
                </dd>
            </div>
        </div>
    );
}

const HELP = [
    'devices',
    'open',
    'notSynced',
    'turnedOff',
    'media',
    'disconnect',
    'gap',
] as const;

/** What Meta changes about a number that is used on both sides. */
function PhoneAppHelp() {
    const t = useT();
    const [open, setOpen] = useState(false);
    return (
        <div className="rounded-lg border">
            <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium"
                aria-expanded={open}
                onClick={() => setOpen((o) => !o)}
            >
                <Info className="size-4 shrink-0 text-muted-foreground" />
                {t('channels.phoneApp.help.title')}
                <ChevronDown
                    className={cn(
                        'ml-auto size-4 shrink-0 transition-transform motion-reduce:transition-none',
                        open && 'rotate-180',
                    )}
                />
            </button>
            {open && (
                <ul
                    className="list-disc space-y-2 border-t py-3 pr-3 pl-8 text-sm text-muted-foreground"
                    data-testid="phone-app-help"
                >
                    {HELP.map((k) => (
                        <li key={k}>{t(`channels.phoneApp.help.${k}`)}</li>
                    ))}
                </ul>
            )}
        </div>
    );
}
