'use client';

import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
    Ban,
    CalendarClock,
    Check,
    Info,
    ShieldCheck,
    TriangleAlert,
    X,
} from 'lucide-react';
import {
    useDisplayPrefs,
    useFormatDateTime,
} from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { useModKey } from '@/hooks/use-mod-key';
import { useNumbers, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { AssistantExtensionNotice, AssistantPart } from '@/lib/assistant';
import { decidedLine, decisionOf } from '@/lib/assistant-approval';
import { approvalFacts, toolTitle } from '@/lib/assistant-facts';
import { formatTime } from '@/lib/format';
import { initials } from '@/lib/people';
import { cn } from '@/lib/utils';
import { stepLabel, triggerLabel } from '@/app/(panel)/automations/model';
import { ChatContext, useDecideKeys } from './chat-context';
import { LookTile } from './look-tile';

/** A shortcut inside a button; touch screens have no such keys. */
export function KeyHint({ children }: { children: ReactNode }) {
    return (
        <Kbd
            aria-hidden
            className="ml-1 rounded-full px-1.5 normal-case pointer-coarse:hidden"
        >
            {children}
        </Kbd>
    );
}

/** How long "Press again to approve" stands. */
const AGAIN_MS = 4000;

const text = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * A change waits here until the member decides: who or what it is about, all
 * it would do, and what the buttons do.
 */
export function ApprovalCard({ part }: { part: AssistantPart }) {
    const t = useT();
    const mod = useModKey();
    const card = useRef<HTMLDivElement>(null);
    const { decide, running, waiting } = useContext(ChatContext);
    const [again, setAgain] = useState(false);
    const callId = part.id ?? '';
    const d = decisionOf(t, part);
    const keys = waiting === callId && !running;

    useEffect(() => {
        if (!again) return;
        const timer = setTimeout(() => setAgain(false), AGAIN_MS);
        return () => clearTimeout(timer);
    }, [again]);

    const approve = () => {
        setAgain(false);
        decide(callId, true);
    };
    useDecideKeys(card, keys, {
        yes: () => (d.final && !again ? setAgain(true) : approve()),
        no: () => decide(callId, false),
    });

    return (
        <div
            ref={card}
            role="group"
            aria-label={d.title}
            data-testid="assistant-tool"
            data-tool={part.name}
            data-state="pending"
            className="my-2 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs"
        >
            <div className="grid gap-3 p-4" data-testid="assistant-approval">
                <div className="flex items-center gap-3">
                    <LookTile
                        icon={d.icon}
                        color={d.color}
                        className="size-10 rounded-xl [&>svg]:size-5"
                    />
                    <div className="min-w-0 flex-1">
                        <p className="font-semibold break-words">{d.title}</p>
                        <p className="text-xs text-muted-foreground">
                            {t('assistant.decide.waits')}
                            {d.kind !== 'plain' && ` · ${toolTitle(t, part)}`}
                        </p>
                    </div>
                </div>
                <About part={part} campaign={d.kind === 'campaign'} />
                {part.extension && <PrivacyNotice ext={part.extension} />}
                <p
                    className={cn(
                        'flex items-start gap-2 text-xs',
                        d.final
                            ? 'font-medium text-destructive'
                            : 'text-muted-foreground',
                    )}
                    data-testid="assistant-approval-effect"
                >
                    {d.final ? (
                        <TriangleAlert
                            aria-hidden
                            className="size-4 shrink-0"
                        />
                    ) : (
                        <Info aria-hidden className="size-4 shrink-0" />
                    )}
                    {d.effect}
                </p>
            </div>
            <div className="flex flex-wrap gap-2 border-t bg-muted/50 px-4 py-3">
                <Button
                    size="sm"
                    disabled={running}
                    onClick={approve}
                    data-testid="assistant-approve"
                    data-again={again || undefined}
                    aria-keyshortcuts={
                        keys ? 'Meta+Enter Control+Enter' : undefined
                    }
                    className="h-auto min-h-8 whitespace-normal pointer-coarse:min-h-11"
                >
                    {d.kind === 'campaign' ? <CalendarClock /> : <Check />}
                    <span aria-live="polite">
                        {again ? t('assistant.decide.again') : d.approve}
                    </span>
                    {keys && <KeyHint>{mod('⏎')}</KeyHint>}
                </Button>
                <Button
                    size="sm"
                    variant="ghost"
                    disabled={running}
                    onClick={() => decide(callId, false)}
                    data-testid="assistant-deny"
                    aria-keyshortcuts={
                        keys ? 'Meta+Backspace Control+Backspace' : undefined
                    }
                    className="pointer-coarse:min-h-11"
                >
                    <X /> {t('assistant.approval.deny')}
                    {keys && <KeyHint>{mod('⌫')}</KeyHint>}
                </Button>
            </div>
        </div>
    );
}

/** Who or what the change is about, and everything else it says. */
function About({ part, campaign }: { part: AssistantPart; campaign: boolean }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const prefs = useDisplayPrefs();
    const numbers = useNumbers();
    const args = { ...part.args };
    const person =
        part.name === 'create_contact' && (text(args.name) || text(args.phone));
    const at = text(args.scheduled_at);
    const phone = text(args.phone);
    if (person) {
        delete args.name;
        delete args.phone;
    }
    if (campaign) delete args.scheduled_at;
    const unknown = t('assistant.tool.peopleUnknown');
    const cost = part.cost;
    const fee = !cost
        ? null
        : cost.amount === null || !cost.currency
          ? unknown
          : numbers.amount(cost.amount, cost.currency);
    const facts = approvalFacts(
        {
            t,
            date: formatDateTime,
            step: (type) => stepLabel(type, t),
            trigger: (type) => triggerLabel(type, t),
            records: part.records,
            people: campaign ? undefined : part.people,
            cost: campaign ? undefined : cost,
            credits: part.credits,
            money: numbers.amount,
        },
        part.name ?? '',
        args,
    );
    return (
        <>
            {campaign && (
                <dl
                    className="grid divide-y rounded-xl border sm:grid-cols-3 sm:divide-x sm:divide-y-0"
                    data-testid="assistant-approval-campaign"
                >
                    <Figure
                        value={
                            part.people?.count == null
                                ? unknown
                                : numbers.number(part.people.count)
                        }
                        label={t('assistant.decide.people')}
                    />
                    <Figure
                        value={
                            fee !== null && cost && cost.unpriced > 0
                                ? t('assistant.tool.costAtLeast', {
                                      amount: fee,
                                  })
                                : (fee ?? unknown)
                        }
                        label={t('assistant.decide.cost')}
                    />
                    <Figure
                        value={
                            at
                                ? formatTime(at, prefs)
                                : t('assistant.decide.now')
                        }
                        label={
                            at
                                ? new Intl.DateTimeFormat(prefs.locale, {
                                      dateStyle: 'long',
                                      timeZone: prefs.timeZone,
                                  }).format(new Date(at))
                                : t('assistant.decide.nowDetail')
                        }
                    />
                </dl>
            )}
            {(person || facts.length > 0) && (
                <div
                    className="grid gap-3 rounded-xl border p-3"
                    data-testid="assistant-approval-facts"
                >
                    {person && (
                        <div className="flex items-center gap-3">
                            <span
                                aria-hidden
                                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary"
                            >
                                {initials(person)}
                            </span>
                            <div className="min-w-0">
                                <p className="text-sm font-medium break-words">
                                    {person}
                                </p>
                                {phone && phone !== person && (
                                    <p className="text-xs text-muted-foreground tabular-nums">
                                        {phone}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}
                    {facts.length > 0 && (
                        <dl className="grid gap-2 text-xs">
                            {facts.map((f, i) => (
                                <div key={i} className="min-w-0">
                                    <dt className="text-muted-foreground">
                                        {f.label}
                                    </dt>
                                    <dd className="text-sm break-words whitespace-pre-wrap">
                                        {f.value}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    )}
                </div>
            )}
        </>
    );
}

function Figure({ value, label }: { value: string; label: string }) {
    return (
        <div className="flex min-w-0 flex-col-reverse justify-end px-4 py-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-lg font-semibold break-words tabular-nums">
                {value}
            </dd>
        </div>
    );
}

/** A decided change, in one line. */
export function DecidedLine({ part }: { part: AssistantPart }) {
    const t = useT();
    const done = part.state === 'done';
    return (
        <div
            data-testid="assistant-tool"
            data-tool={part.name}
            data-state={part.state}
            className="my-2 flex items-center gap-2.5 rounded-xl border bg-card px-4 py-2.5 text-sm"
        >
            {done ? (
                <Check aria-hidden className="size-4 shrink-0 text-success" />
            ) : part.state === 'denied' ? (
                <X aria-hidden className="size-4 shrink-0" />
            ) : (
                <Ban aria-hidden className="size-4 shrink-0" />
            )}
            <span className="min-w-0 flex-1 font-medium break-words">
                {decidedLine(t, part)}
            </span>
            <span
                className={done ? 'sr-only' : 'text-xs text-muted-foreground'}
            >
                {part.state === 'denied'
                    ? t('assistant.decide.youDeclined')
                    : t(`assistant.tool.${part.state}` as MessageKey)}
            </span>
        </div>
    );
}

/**
 * The privacy declaration of an extension a call installs: approving the
 * call accepts it for the workspace, as the Market's install button does.
 */
function PrivacyNotice({ ext }: { ext: AssistantExtensionNotice }) {
    const t = useT();
    const p = ext.privacy;
    return (
        <div
            className="grid gap-1.5 rounded-lg border bg-background p-2.5 text-xs"
            data-testid="assistant-extension-privacy"
        >
            <p className="flex items-center gap-1.5 font-medium">
                <ShieldCheck className="size-3.5 text-primary" />
                {t('assistant.approval.privacy', {
                    name: ext.name,
                    version: p.version,
                })}
            </p>
            <p>
                <span className="font-medium">{t('market.privacy.role')}:</span>{' '}
                {p.role}
            </p>
            <p>
                <span className="font-medium">
                    {t('market.privacy.flows')}:
                </span>{' '}
                {p.flows.length === 0
                    ? t('market.privacy.noFlows')
                    : p.flows
                          .map(
                              (f) =>
                                  `${f.purpose} (${f.data.join(', ')}${f.destination ? ` → ${f.destination}` : ''})`,
                          )
                          .join('; ')}
            </p>
            {p.stored.length > 0 && (
                <p>
                    <span className="font-medium">
                        {t('market.privacy.stored')}:
                    </span>{' '}
                    {p.stored
                        .map(
                            (s) =>
                                `${s.purpose ?? s.data.join(', ')} (${t(`market.privacy.forms.${s.form}` as MessageKey)}, ${t(`market.privacy.retention.${s.retention}` as MessageKey)})`,
                        )
                        .join('; ')}
                </p>
            )}
            {p.not_done.length > 0 && (
                <p>
                    <span className="font-medium">
                        {t('market.privacy.notDone')}:
                    </span>{' '}
                    {p.not_done.join('; ')}
                </p>
            )}
            <p>
                <span className="font-medium">
                    {t('market.privacy.responsibility')}:
                </span>{' '}
                {p.responsibility}
            </p>
            <p className="text-muted-foreground">
                {p.subprocessor
                    ? t('market.privacy.subprocessor')
                    : t('market.privacy.noSubprocessor')}{' '}
                {t('assistant.approval.privacyAccept')}
            </p>
            <Link
                href={`/market/${encodeURIComponent(ext.key)}`}
                target="_blank"
                className="font-medium text-primary underline-offset-4 hover:underline"
                data-testid="assistant-extension-privacy-link"
            >
                {t('assistant.approval.privacyFull')}
            </Link>
        </div>
    );
}
