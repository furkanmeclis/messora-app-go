'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import {
    AlertCircle,
    FlaskConical,
    Info,
    Play,
    TriangleAlert,
    UserRound,
    X,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioCards } from '@/components/ui/radio-cards';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Contact } from '@/lib/types';
import { loadContactsAction } from '../contacts/actions';
import { ContactChoice } from '../contacts/merge-dialog';
import { contactName } from '../contacts/shared';
import { TagsInput } from '../contacts/tags-input';
import { TimelineItem } from './[id]/runs/runs-client';
import { type TryInput, type TryResult, tryAutomationAction } from './actions';
import { isAIStep } from './model';
import type { TraceState } from './nodes';

type Step = TryResult['steps'][number];
type Consent = 'opted_in' | 'unknown' | 'opted_out';

const VARS = ['var1', 'var2', 'var3', 'var4', 'var5'] as const;
const CONSENTS: Consent[] = ['opted_in', 'unknown', 'opted_out'];

/** Events in which the customer wrote something. */
const WITH_MESSAGE = [
    'message_received',
    'new_contact',
    'campaign_reply',
    'template_button',
    'subscription_request',
    'ai_escalation',
];

/** The path of a try, for the canvas. */
export function traceOf(r: TryResult): TraceState {
    const order = new Map<string, number[]>();
    r.visited.forEach((id, i) =>
        order.set(id, [...(order.get(id) ?? []), i + 1]),
    );
    const last = r.visited.at(-1);
    return {
        order,
        stop:
            r.ended === 'failed' && last
                ? { id: last, kind: 'failed' }
                : undefined,
    };
}

/** Brings the answer to the top of the panel, without moving the page. */
function showStart(el: HTMLElement | null) {
    const box = el?.closest('aside');
    if (!el || !box) return;
    const header = 60;
    box.scrollTop +=
        el.getBoundingClientRect().top - box.getBoundingClientRect().top;
    box.scrollTop -= header;
}

/** What a person is asked before one step is really carried out. */
function performKind(s: Step): 'ai' | 'http' | 'email' | 'message' {
    if (isAIStep(s.action)) return 'ai';
    if (s.action === 'http_request') return 'http';
    return s.action === 'send_email' ? 'email' : 'message';
}

/**
 * Goes through the flow on the canvas, saved or not, with a contact or
 * made-up data and shows step by step what it would do. Nothing is sent or
 * changed; one step at a time can be carried out on purpose.
 */
export function TryPanel({
    flow,
    flowKey,
    eventVariables,
    tags,
    onResult,
    onStep,
    onClose,
}: {
    /** The flow as it stands; null after showing what is wrong in it. */
    flow: () => Pick<
        TryInput,
        'automation_id' | 'trigger_type' | 'trigger' | 'steps'
    > | null;
    /** Changes with the flow: an earlier answer no longer counts. */
    flowKey: string;
    /** The values an extension event brings. */
    eventVariables: readonly { key: string; label: string }[];
    tags: string[];
    onResult: (trace: TraceState | null) => void;
    onStep: (id: string) => void;
    onClose: () => void;
}) {
    const t = useT();
    const ask = useConfirm();
    const { t: type, o: trigger } = JSON.parse(flowKey) as {
        t: string;
        o?: { reaction?: 'positive' | 'negative' };
    };
    const [kind, setKind] = useState<'contact' | 'sample'>('sample');
    const [contact, setContact] = useState<Contact | null>(null);
    const [sample, setSample] = useState<Record<string, string>>({});
    const [sampleTags, setSampleTags] = useState<string[]>([]);
    const [consent, setConsent] = useState<Consent>('opted_in');
    const [message, setMessage] = useState('');
    const [reaction, setReaction] = useState<'positive' | 'negative' | ''>('');
    const [data, setData] = useState<Record<string, string>>({});
    const [result, setResult] = useState<{ key: string; r: TryResult } | null>(
        null,
    );
    /** What steps carried out here answered; asked once, used again. */
    const [answers, setAnswers] = useState<
        Record<string, Record<string, string>>
    >({});
    const [error, setError] = useState('');
    const [pending, start] = useTransition();
    const [performing, setPerforming] = useState('');
    const heading = useRef<HTMLHeadingElement>(null);
    const outcome = useRef<HTMLDivElement>(null);
    useEffect(() => heading.current?.focus(), []);

    // The answer belongs to this flow and these data.
    const key = JSON.stringify([
        flowKey,
        kind === 'contact' ? contact?.id : [sample, sampleTags, consent],
        message,
        reaction,
        data,
    ]);
    const shown = result?.key === key ? result.r : null;
    const stale = !!result && !shown;
    useEffect(() => {
        if (stale) onResult(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the answer stops counting
    }, [stale]);

    const run = (perform?: Step) =>
        start(async () => {
            const f = flow();
            if (!f) return;
            if (kind === 'contact' && !contact) {
                setError(t('automations.try.chooseContact'));
                return;
            }
            setError('');
            setPerforming(perform?.step_id ?? '');
            const kept = result?.key === key ? answers : {};
            const filled = Object.fromEntries(
                Object.entries(sample).filter(([, v]) => v.trim()),
            );
            const given = Object.fromEntries(
                Object.entries(data).filter(([, v]) => v.trim()),
            );
            const r = await tryAutomationAction({
                ...f,
                ...(kind === 'contact'
                    ? { contact_id: contact!.id }
                    : {
                          sample: {
                              ...filled,
                              tags: sampleTags,
                              marketing_consent: consent,
                          },
                      }),
                ...(WITH_MESSAGE.includes(type) && message.trim()
                    ? { message: message.trim() }
                    : {}),
                ...(type === 'reaction' && reaction ? { reaction } : {}),
                ...(type === 'extension_event' ? { data: given } : {}),
                ...(Object.keys(kept).length > 0 ? { results: kept } : {}),
                ...(perform ? { perform_step_id: perform.step_id } : {}),
            });
            setPerforming('');
            if (!r.ok) {
                const fields = Object.values(r.fieldErrors ?? {});
                setError(fields.length > 0 ? fields.join(' ') : r.message);
                if (r.upgrade) notify(r);
                return;
            }
            const done = perform
                ? r.data.steps.find(
                      (s) => s.step_id === perform.step_id && s.performed,
                  )
                : undefined;
            setAnswers(
                done?.vars ? { ...kept, [done.step_id]: done.vars } : kept,
            );
            setResult({ key, r: r.data });
            onResult(r.data.matched ? traceOf(r.data) : null);
            requestAnimationFrame(() => {
                // The button of a step that was carried out is gone.
                if (perform) outcome.current?.focus({ preventScroll: true });
                else showStart(outcome.current);
            });
        });

    const perform = async (s: Step) => {
        const k = performKind(s);
        const ok = await ask({
            title: t(`automations.try.perform.${k}.title`),
            description: t(`automations.try.perform.${k}.body`, {
                name: contact ? contactName(t, contact) : '',
            }),
            confirmLabel: t(`automations.try.perform.${k}.confirm`),
        });
        if (ok) run(s);
    };

    const text = (k: string, label: string, props = {}) => (
        <Field key={k}>
            <FieldLabel htmlFor={`try-${k}`}>{label}</FieldLabel>
            <Input
                id={`try-${k}`}
                maxLength={255}
                value={sample[k] ?? ''}
                onChange={(e) =>
                    setSample((v) => ({ ...v, [k]: e.target.value }))
                }
                {...props}
            />
        </Field>
    );

    return (
        <div
            data-testid="try-panel"
            onKeyDown={(e) => {
                // The panel stands inside the editor's form: Enter tries
                // the flow and never saves it.
                if (
                    e.key === 'Enter' &&
                    !e.defaultPrevented &&
                    (e.target as HTMLElement).tagName === 'INPUT'
                ) {
                    e.preventDefault();
                    if (
                        !pending &&
                        (e.target as HTMLInputElement).type !== 'search'
                    )
                        run();
                }
            }}
        >
            <div className="sticky top-0 z-10 flex items-center gap-2 border-b bg-card/95 px-3 py-2 backdrop-blur">
                <span className="flex size-7 items-center justify-center rounded-md bg-muted">
                    <FlaskConical className="size-4" />
                </span>
                <h2
                    ref={heading}
                    tabIndex={-1}
                    className="min-w-0 flex-1 truncate rounded-sm text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    {t('automations.try.title')}
                </h2>
                <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('automations.try.close')}
                    onClick={onClose}
                >
                    <X />
                </Button>
            </div>
            <div className="space-y-5 p-4">
                <p className="text-xs text-muted-foreground">
                    {t('automations.try.intro')}
                </p>
                <FieldGroup>
                    <Field>
                        <FieldLabel>{t('automations.try.with')}</FieldLabel>
                        <Segmented
                            fill
                            aria-label={t('automations.try.with')}
                            value={kind}
                            onValueChange={setKind}
                            options={[
                                {
                                    value: 'sample',
                                    label: t('automations.try.sample'),
                                },
                                {
                                    value: 'contact',
                                    label: t('automations.try.contact'),
                                },
                            ]}
                        />
                    </Field>
                    {kind === 'contact' ? (
                        <ContactSearch value={contact} onChange={setContact} />
                    ) : (
                        <>
                            {text('name', t('params.fields.name'))}
                            <Field>
                                <FieldLabel htmlFor="try-tags">
                                    {t('automations.try.tags')}
                                </FieldLabel>
                                <TagsInput
                                    id="try-tags"
                                    value={sampleTags}
                                    onChange={setSampleTags}
                                    suggestions={tags.map((name) => ({
                                        name,
                                        color: 'gray',
                                    }))}
                                />
                            </Field>
                            <Field>
                                <FieldLabel htmlFor="try-consent">
                                    {t('consent.filters.marketing')}
                                </FieldLabel>
                                <Select
                                    value={consent}
                                    onValueChange={(v) =>
                                        setConsent(v as Consent)
                                    }
                                >
                                    <SelectTrigger
                                        id="try-consent"
                                        className="w-full"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {CONSENTS.map((c) => (
                                            <SelectItem key={c} value={c}>
                                                {t(`consent.statuses.${c}`)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <details className="rounded-lg border p-3">
                                <summary className="cursor-pointer text-sm font-medium">
                                    {t('automations.try.more')}
                                </summary>
                                <FieldGroup className="mt-3">
                                    {text('phone', t('params.fields.phone'), {
                                        type: 'tel',
                                        maxLength: 32,
                                    })}
                                    {text('email', t('params.fields.email'), {
                                        type: 'email',
                                    })}
                                    {VARS.map((v) =>
                                        text(v, t(`params.fields.${v}`)),
                                    )}
                                </FieldGroup>
                            </details>
                        </>
                    )}
                    {WITH_MESSAGE.includes(type) && (
                        <Field>
                            <FieldLabel htmlFor="try-message">
                                {t('automations.try.customerMessage')}
                            </FieldLabel>
                            <Textarea
                                id="try-message"
                                rows={2}
                                maxLength={4096}
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                            />
                            <FieldDescription>
                                {t('automations.try.customerMessageHint')}
                            </FieldDescription>
                        </Field>
                    )}
                    {type === 'reaction' && (
                        <Field>
                            <FieldLabel>
                                {t('automations.try.reaction')}
                            </FieldLabel>
                            <Segmented
                                fill
                                aria-label={t('automations.try.reaction')}
                                value={
                                    reaction || trigger?.reaction || 'positive'
                                }
                                onValueChange={setReaction}
                                options={(
                                    ['positive', 'negative'] as const
                                ).map((v) => ({
                                    value: v,
                                    label: t(`automations.try.reactions.${v}`),
                                }))}
                            />
                        </Field>
                    )}
                    {eventVariables.map((v) => (
                        <Field key={v.key}>
                            <FieldLabel htmlFor={`try-event-${v.key}`}>
                                {v.label}
                            </FieldLabel>
                            <Input
                                id={`try-event-${v.key}`}
                                maxLength={1000}
                                value={data[v.key] ?? ''}
                                onChange={(e) =>
                                    setData((d) => ({
                                        ...d,
                                        [v.key]: e.target.value,
                                    }))
                                }
                            />
                        </Field>
                    ))}
                </FieldGroup>
                {error && (
                    <Alert variant="destructive" data-testid="try-error">
                        <AlertCircle />
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
                <Button
                    type="button"
                    className="w-full"
                    disabled={pending}
                    onClick={() => run()}
                    data-testid="try-run"
                >
                    {pending && !performing ? <Spinner /> : <Play />}{' '}
                    {t('automations.try.run')}
                </Button>
                <div
                    ref={outcome}
                    role="status"
                    tabIndex={-1}
                    className="outline-none"
                >
                    {stale && !pending && (
                        <p className="text-xs text-muted-foreground">
                            {t('automations.try.stale')}
                        </p>
                    )}
                    {shown && (
                        <Outcome
                            result={shown}
                            sample={kind === 'sample'}
                            pending={pending}
                            performing={performing}
                            onPerform={(s) => void perform(s)}
                            onStep={onStep}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}

function Outcome({
    result: r,
    sample,
    pending,
    performing,
    onPerform,
    onStep,
}: {
    result: TryResult;
    sample: boolean;
    pending: boolean;
    performing: string;
    onPerform: (s: Step) => void;
    onStep: (id: string) => void;
}) {
    const t = useT();
    return (
        <section
            aria-labelledby="try-result"
            className="space-y-3"
            data-testid="try-result"
            data-matched={r.matched}
            data-ended={r.ended}
        >
            <h3 id="try-result" className="text-sm font-medium">
                {t('automations.try.result')}
            </h3>
            {!r.matched && (
                <Alert>
                    <TriangleAlert />
                    <AlertDescription>
                        {t('automations.try.notMatched')}
                    </AlertDescription>
                </Alert>
            )}
            {r.notices.map((n) => (
                <Alert key={n} data-testid={`try-notice-${n}`}>
                    <Info />
                    <AlertDescription>
                        {t(`automations.try.notices.${n}`)}
                    </AlertDescription>
                </Alert>
            ))}
            {r.matched && r.steps.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    {t('automations.try.noSteps')}
                </p>
            )}
            {r.steps.length > 0 && (
                <ol className="relative space-y-4 border-l pl-5">
                    {r.steps.map((s, i) => (
                        <TimelineItem
                            key={`${s.step_id}-${i}`}
                            step={s}
                            // The wait is passed over here.
                            outcome={
                                s.outcome === 'waiting' ? 'waited' : s.outcome
                            }
                            onSelect={
                                s.step_id ? () => onStep(s.step_id) : undefined
                            }
                        >
                            <div className="mt-1 space-y-2">
                                {s.performed && (
                                    <Badge variant="secondary">
                                        {t('automations.try.performed')}
                                    </Badge>
                                )}
                                {s.outcome === 'not_run' && (
                                    <p className="text-xs text-muted-foreground">
                                        {t('automations.try.notRun')}
                                    </p>
                                )}
                                {s.uncertain && (
                                    <p className="flex gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                                        <TriangleAlert
                                            className="mt-0.5 size-3.5 shrink-0"
                                            aria-hidden
                                        />
                                        {t('automations.try.uncertain')}
                                    </p>
                                )}
                                {Object.entries(s.vars ?? {}).map(([k, v]) => (
                                    <p
                                        key={k}
                                        className="text-xs wrap-anywhere text-muted-foreground"
                                    >
                                        <code>{k}</code>: {v}
                                    </p>
                                ))}
                                {s.can_perform && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={pending}
                                        onClick={() => onPerform(s)}
                                    >
                                        {performing === s.step_id && (
                                            <Spinner />
                                        )}
                                        {t(
                                            `automations.try.perform.${performKind(s)}.button`,
                                        )}
                                    </Button>
                                )}
                            </div>
                        </TimelineItem>
                    ))}
                </ol>
            )}
            {r.matched && (
                <p className="text-xs text-muted-foreground">
                    {t(
                        `automations.try.ended.${r.ended === 'failed' ? 'failed' : 'completed'}` as MessageKey,
                    )}{' '}
                    {sample && t('automations.try.sampleNote')}
                </p>
            )}
        </section>
    );
}

function ContactSearch({
    value,
    onChange,
}: {
    value: Contact | null;
    onChange: (c: Contact | null) => void;
}) {
    const t = useT();
    const [q, setQ] = useState('');
    const [found, setFound] = useState<Contact[] | null>(null);
    const text = q.trim();
    useEffect(() => {
        if (value || text.length < 2) return;
        let stale = false;
        const timer = setTimeout(async () => {
            const r = await loadContactsAction(
                new URLSearchParams({ q: text }).toString(),
            );
            if (!stale) setFound(r.ok ? r.data.contacts.slice(0, 6) : []);
        }, 300);
        return () => {
            stale = true;
            clearTimeout(timer);
        };
    }, [text, value]);
    if (value)
        return (
            <div
                className="flex items-center gap-2 rounded-lg border p-2 text-sm"
                data-testid="try-contact"
            >
                <UserRound className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate font-medium">
                    {contactName(t, value)}
                </span>
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onChange(null)}
                >
                    {t('automations.try.otherContact')}
                </Button>
            </div>
        );
    return (
        <div className="space-y-2">
            <Input
                type="search"
                aria-label={t('automations.try.searchContact')}
                placeholder={t('contacts.filters.searchPlaceholder')}
                maxLength={100}
                value={q}
                onChange={(e) => setQ(e.target.value)}
            />
            <div role="status">
                {text.length >= 2 && found?.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        {t('common.noResults')}
                    </p>
                )}
            </div>
            {text.length >= 2 && !!found?.length && (
                <RadioCards
                    aria-label={t('automations.try.searchContact')}
                    className="max-h-60 overflow-y-auto"
                    value=""
                    onValueChange={(id) =>
                        onChange(found.find((c) => c.id === id) ?? null)
                    }
                >
                    {found.map((c) => (
                        <ContactChoice key={c.id} contact={c} />
                    ))}
                </RadioCards>
            )}
        </div>
    );
}
