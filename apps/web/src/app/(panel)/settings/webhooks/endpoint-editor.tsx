'use client';

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    useTransition,
} from 'react';
import { useOpenFromQuery } from '@/hooks/use-open-from-query';
import {
    ArrowLeft,
    ArrowRight,
    Check,
    CheckCircle2,
    ChevronDown,
    CircleAlert,
    Copy,
    Globe,
    ListChecks,
    Plus,
    RotateCw,
    Search,
    Send,
    ShieldAlert,
    XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { newIdempotencyKey, notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useNumbers, useT } from '@/i18n/client';
import type { MessageKey, Translate } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    checkEndpointUrl,
    deliveryInFlight,
    eventKey,
    exampleJSON,
    excerpt,
    groupEvents,
    groupOf,
    hasExample,
    matchesQuery,
    selectionState,
    toggleAll,
    type EventGroup,
} from '@/lib/webhook-events';
import {
    createWebhookAction,
    loadWebhookDeliveries,
    sendWebhookTestAction,
    updateWebhookAction,
} from './actions';

type Endpoint = Schemas['WebhookEndpoint'];
type EventInfo = Schemas['WebhookEventTypeInfo'];
type EventType = Schemas['WebhookEventType'];
type Delivery = Schemas['WebhookDelivery'];

const STEPS = ['address', 'events', 'summary'] as const;
type Step = (typeof STEPS)[number];

/** The event's description in the panel's language (API text otherwise). */
export function eventDescription(t: Translate, e: EventInfo): string {
    const key = `webhooks.events.${eventKey(e.type)}` as MessageKey;
    const v = t(key);
    return v === key ? e.description : v;
}

function copy(t: Translate, text: string) {
    void navigator.clipboard.writeText(text).then(
        () => toast.success(t('webhooks.form.copied')),
        () => undefined,
    );
}

/** Shows a signing secret once, with a copy button. */
export function SecretNotice({ secret }: { secret: string }) {
    const t = useT();
    return (
        <div className="space-y-3 text-sm">
            <Alert>
                <AlertDescription>
                    {t('webhooks.secret.notice')}
                </AlertDescription>
            </Alert>
            <div className="flex gap-2">
                <Input
                    readOnly
                    value={secret}
                    className="font-mono text-xs"
                    aria-label={t('webhooks.secret.label')}
                    onFocus={(e) => e.currentTarget.select()}
                />
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t('webhooks.secret.copy')}
                    onClick={() => {
                        void navigator.clipboard.writeText(secret);
                        toast.success(t('webhooks.secret.copied'));
                    }}
                >
                    <Copy />
                </Button>
            </div>
        </div>
    );
}

type Values = {
    url: string;
    description: string;
    events: Set<string>;
    active: boolean;
};

const valuesOf = (e?: Endpoint): Values => ({
    url: e?.url ?? '',
    description: e?.description ?? '',
    events: new Set(e?.event_types ?? []),
    active: e?.active ?? true,
});

const sameValues = (a: Values, b: Values) =>
    a.url.trim() === b.url.trim() &&
    a.description.trim() === b.description.trim() &&
    a.active === b.active &&
    a.events.size === b.events.size &&
    [...a.events].every((x) => b.events.has(x));

/**
 * The endpoint form in a side sheet: address, events (grouped, searchable,
 * with example payloads), summary. Creating ends on the signing secret and
 * a test delivery; editing opens on the summary with every step free.
 */
export function EndpointEditor({
    catalogue,
    endpoint,
    partner = false,
    open,
    onOpenChange,
    onRotate,
}: {
    catalogue: EventInfo[];
    /** A provider workspace: the Partner API's events are saved through it. */
    partner?: boolean;
    /** Set to edit this endpoint; create otherwise. */
    endpoint?: Endpoint;
    open: boolean;
    onOpenChange: (o: boolean) => void;
    /** Edit mode: starts the secret rotation (the table's flow). */
    onRotate?: () => void;
}) {
    const t = useT();
    const editing = endpoint !== undefined;
    const [initial, setInitial] = useState(() => valuesOf(endpoint));
    const [v, setV] = useState(initial);
    const [step, setStep] = useState<Step>(editing ? 'summary' : 'address');
    const [reached, setReached] = useState(editing ? 2 : 0);
    const [touched, setTouched] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [created, setCreated] = useState<
        Schemas['WebhookEndpointSecret'] | null
    >(null);
    const [idem] = useState(newIdempotencyKey);
    const [pending, start] = useTransition();

    const url = checkEndpointUrl(v.url);
    const dirty = !sameValues(v, initial);
    const index = STEPS.indexOf(step);
    const canLeave = (s: Step) =>
        s === 'address' ? url.ok : s === 'events' ? v.events.size > 0 : true;

    const goTo = (i: number) => {
        // Moving forward needs the steps before to be valid.
        for (let j = 0; j < i; j++) {
            if (!canLeave(STEPS[j]!)) {
                setTouched(true);
                setStep(STEPS[j]!);
                return;
            }
        }
        setStep(STEPS[i]!);
        setReached((r) => Math.max(r, i));
    };

    const submit = () =>
        start(async () => {
            const input = {
                url: v.url,
                description: v.description,
                event_types: catalogue
                    .map((e) => e.type)
                    .filter((x) => v.events.has(x)) as EventType[],
                active: v.active,
                partner,
            };
            if (editing) {
                const r = await updateWebhookAction(endpoint.id, input);
                if (!r.ok) setErrors(r.fieldErrors ?? {});
                if (notify(r)) {
                    setErrors({});
                    const saved = valuesOf(r.data);
                    setInitial(saved);
                    setV(saved);
                }
                if (!r.ok && r.fieldErrors?.url) setStep('address');
                return;
            }
            const r = await createWebhookAction(input, idem);
            if (!r.ok) {
                setErrors(r.fieldErrors ?? {});
                notify(r);
                if (r.fieldErrors?.url || r.fieldErrors?.description)
                    setStep('address');
                else if (r.fieldErrors?.event_types) setStep('events');
                return;
            }
            setCreated(r.data);
        });

    const title = created
        ? t('webhooks.form.createdTitle')
        : editing
          ? t('webhooks.edit.title')
          : t('webhooks.add.title');
    const description = created
        ? t('webhooks.form.createdBody')
        : editing
          ? t('webhooks.edit.description')
          : t('webhooks.add.description');

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
                data-testid="webhook-editor"
            >
                <SheetHeader className="border-b pr-12">
                    <SheetTitle className="text-lg font-semibold">
                        {title}
                    </SheetTitle>
                    <SheetDescription>{description}</SheetDescription>
                    {!created && (
                        <Stepper
                            current={index}
                            reached={reached}
                            onSelect={goTo}
                        />
                    )}
                </SheetHeader>

                <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                    {created ? (
                        <div className="space-y-6">
                            <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm">
                                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                                <div className="min-w-0">
                                    <p className="font-medium">
                                        {t('webhooks.form.createdTitle')}
                                    </p>
                                    <p className="truncate font-mono text-xs text-muted-foreground">
                                        {created.endpoint.url}
                                    </p>
                                </div>
                            </div>
                            <SecretNotice secret={created.secret} />
                            <TestPanel endpointId={created.endpoint.id} />
                        </div>
                    ) : step === 'address' ? (
                        <AddressStep
                            v={v}
                            setV={setV}
                            touched={touched}
                            errors={errors}
                        />
                    ) : step === 'events' ? (
                        <EventsStep
                            catalogue={catalogue}
                            selected={v.events}
                            onChange={(events) =>
                                setV((p) => ({ ...p, events }))
                            }
                            error={
                                errors.event_types ??
                                (touched && v.events.size === 0
                                    ? t('webhooks.form.noneSelected')
                                    : undefined)
                            }
                        />
                    ) : (
                        <SummaryStep
                            catalogue={catalogue}
                            v={v}
                            setV={setV}
                            onEdit={(s) => setStep(s)}
                            endpoint={endpoint}
                            onRotate={onRotate}
                        />
                    )}
                </div>

                <footer className="flex flex-wrap items-center gap-2 border-t bg-muted/30 p-4">
                    {created ? (
                        <Button
                            className="ml-auto"
                            onClick={() => onOpenChange(false)}
                        >
                            {t('webhooks.add.done')}
                        </Button>
                    ) : (
                        <>
                            {index > 0 && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => setStep(STEPS[index - 1]!)}
                                    disabled={pending}
                                >
                                    <ArrowLeft /> {t('webhooks.form.back')}
                                </Button>
                            )}
                            {editing && dirty && (
                                <span className="text-xs text-muted-foreground">
                                    {t('webhooks.form.unsaved')}
                                </span>
                            )}
                            <div className="ml-auto flex gap-2">
                                {editing && index < STEPS.length - 1 && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => goTo(index + 1)}
                                    >
                                        {t('webhooks.form.next')} <ArrowRight />
                                    </Button>
                                )}
                                {!editing && index < STEPS.length - 1 ? (
                                    <Button
                                        type="button"
                                        onClick={() => {
                                            if (!canLeave(step)) {
                                                setTouched(true);
                                                return;
                                            }
                                            goTo(index + 1);
                                        }}
                                    >
                                        {t('webhooks.form.next')} <ArrowRight />
                                    </Button>
                                ) : (
                                    (!editing ||
                                        index === STEPS.length - 1) && (
                                        <Button
                                            type="button"
                                            onClick={() => {
                                                if (
                                                    !url.ok ||
                                                    v.events.size === 0
                                                ) {
                                                    goTo(STEPS.length - 1);
                                                    return;
                                                }
                                                submit();
                                            }}
                                            disabled={
                                                pending || (editing && !dirty)
                                            }
                                        >
                                            {pending ? <Spinner /> : <Check />}
                                            {editing
                                                ? t('webhooks.form.save')
                                                : t('webhooks.form.create')}
                                        </Button>
                                    )
                                )}
                            </div>
                        </>
                    )}
                </footer>
            </SheetContent>
        </Sheet>
    );
}

function Stepper({
    current,
    reached,
    onSelect,
}: {
    current: number;
    reached: number;
    onSelect: (i: number) => void;
}) {
    const t = useT();
    return (
        <ol
            className="mt-3 flex items-center gap-1 sm:gap-2"
            aria-label={t('webhooks.form.stepOf', {
                current: current + 1,
                total: STEPS.length,
            })}
        >
            {STEPS.map((s, i) => {
                const done = i < current;
                const on = i === current;
                return (
                    <li key={s} className="flex min-w-0 flex-1 items-center">
                        <button
                            type="button"
                            onClick={() => onSelect(i)}
                            disabled={i > reached}
                            aria-current={on ? 'step' : undefined}
                            className={cn(
                                'flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 disabled:pointer-events-none disabled:opacity-50 sm:text-sm',
                                on && 'bg-accent text-accent-foreground',
                            )}
                        >
                            <span
                                className={cn(
                                    'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums',
                                    done &&
                                        'border-transparent bg-success/15 text-success',
                                    on &&
                                        'border-transparent bg-primary text-primary-foreground',
                                )}
                            >
                                {done ? <Check className="size-3.5" /> : i + 1}
                            </span>
                            <span className="truncate">
                                {t(`webhooks.form.steps.${s}`)}
                            </span>
                        </button>
                    </li>
                );
            })}
        </ol>
    );
}

function AddressStep({
    v,
    setV,
    touched,
    errors,
}: {
    v: Values;
    setV: React.Dispatch<React.SetStateAction<Values>>;
    touched: boolean;
    errors: Record<string, string>;
}) {
    const t = useT();
    const check = checkEndpointUrl(v.url);
    const urlError =
        errors.url ??
        (!check.ok && (touched || (v.url !== '' && check.error !== 'empty'))
            ? t(`webhooks.form.urlErrors.${check.error}`)
            : undefined);
    return (
        <div className="space-y-6">
            <div className="space-y-2">
                <Label htmlFor="webhook-url">{t('webhooks.fields.url')}</Label>
                <div className="relative">
                    <Globe className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        id="webhook-url"
                        type="url"
                        inputMode="url"
                        autoComplete="off"
                        spellCheck={false}
                        autoFocus
                        maxLength={2048}
                        className="pl-9 font-mono text-sm"
                        placeholder={t('webhooks.fields.urlPlaceholder')}
                        value={v.url}
                        aria-invalid={urlError ? true : undefined}
                        aria-describedby="webhook-url-hint"
                        onChange={(e) =>
                            setV((p) => ({ ...p, url: e.target.value }))
                        }
                    />
                </div>
                {urlError ? (
                    <p
                        role="alert"
                        id="webhook-url-hint"
                        className="text-sm text-destructive"
                    >
                        {urlError}
                    </p>
                ) : (
                    <p
                        id="webhook-url-hint"
                        className="text-xs text-muted-foreground"
                    >
                        {t('webhooks.form.urlHint')}
                    </p>
                )}
                {check.ok && check.insecure && (
                    <Hint tone="warn" testId="webhook-url-insecure">
                        {t('webhooks.form.insecure')}
                    </Hint>
                )}
                {check.ok && check.private && (
                    <Hint tone="info" testId="webhook-url-private">
                        {t('webhooks.form.privateNetwork')}
                    </Hint>
                )}
            </div>
            <div className="space-y-2">
                <Label htmlFor="webhook-description">
                    {t('webhooks.fields.description')}
                </Label>
                <Input
                    id="webhook-description"
                    maxLength={500}
                    placeholder={t('webhooks.fields.descriptionPlaceholder')}
                    value={v.description}
                    aria-invalid={errors.description ? true : undefined}
                    onChange={(e) =>
                        setV((p) => ({ ...p, description: e.target.value }))
                    }
                />
                {errors.description ? (
                    <p role="alert" className="text-sm text-destructive">
                        {errors.description}
                    </p>
                ) : (
                    <p className="text-xs text-muted-foreground">
                        {t('webhooks.form.descriptionHint')}
                    </p>
                )}
            </div>
        </div>
    );
}

function Hint({
    tone,
    children,
    testId,
}: {
    tone: 'warn' | 'info';
    children: React.ReactNode;
    testId?: string;
}) {
    const Icon = tone === 'warn' ? ShieldAlert : CircleAlert;
    return (
        <p
            data-testid={testId}
            className={cn(
                'flex items-start gap-2 rounded-lg border px-3 py-2 text-xs',
                tone === 'warn'
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-border bg-muted/40 text-muted-foreground',
            )}
        >
            <Icon className="mt-0.5 size-3.5 shrink-0" />
            <span>{children}</span>
        </p>
    );
}

function EventsStep({
    catalogue,
    selected,
    onChange,
    error,
}: {
    catalogue: EventInfo[];
    selected: Set<string>;
    onChange: (s: Set<string>) => void;
    error?: string;
}) {
    const t = useT();
    const [query, setQuery] = useState('');
    const [example, setExample] = useState<string | null>(null);
    const groups = useMemo(
        () =>
            groupEvents(catalogue, (e) =>
                matchesQuery(
                    query,
                    e.type,
                    eventDescription(t, e),
                    t(`webhooks.groups.${groupOf(e.type)}`),
                ),
            ),
        [catalogue, query, t],
    );
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        type="search"
                        className="pl-9"
                        placeholder={t('webhooks.form.search')}
                        aria-label={t('webhooks.form.search')}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                </div>
                <Badge
                    variant={selected.size ? 'secondary' : 'outline'}
                    className="gap-1"
                    data-testid="webhook-selected-count"
                >
                    <ListChecks className="size-3.5" />
                    {t('webhooks.form.selectedCount', {
                        count: selected.size,
                    })}
                </Badge>
            </div>
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
            {groups.length === 0 && (
                <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                    {t('webhooks.form.noMatch', { query })}
                </p>
            )}
            {groups.map(({ group, events }) => (
                <EventGroupCard
                    key={group}
                    group={group}
                    events={events}
                    selected={selected}
                    onChange={onChange}
                    example={example}
                    onExample={setExample}
                />
            ))}
        </div>
    );
}

function EventGroupCard({
    group,
    events,
    selected,
    onChange,
    example,
    onExample,
}: {
    group: EventGroup;
    events: EventInfo[];
    selected: Set<string>;
    onChange: (s: Set<string>) => void;
    example: string | null;
    onExample: (type: string | null) => void;
}) {
    const t = useT();
    const types = events.map((e) => e.type);
    const state = selectionState(selected, types);
    const name = t(`webhooks.groups.${group}`);
    const count = types.filter((x) => selected.has(x)).length;
    return (
        <section
            className="overflow-hidden rounded-xl border bg-card"
            aria-labelledby={`webhook-group-${group}`}
            data-testid={`webhook-group-${group}`}
        >
            <header className="flex items-center gap-3 border-b bg-muted/30 px-4 py-2.5">
                <Checkbox
                    id={`webhook-group-all-${group}`}
                    checked={state}
                    aria-label={`${t('webhooks.form.selectAll')}: ${name}`}
                    onCheckedChange={() =>
                        onChange(toggleAll(selected, types, state !== true))
                    }
                />
                <h3
                    id={`webhook-group-${group}`}
                    className="flex-1 text-sm font-semibold"
                >
                    {name}
                </h3>
                <span className="text-xs text-muted-foreground tabular-nums">
                    {t('webhooks.form.groupCount', {
                        selected: count,
                        total: types.length,
                    })}
                </span>
            </header>
            <ul className="divide-y">
                {events.map((e) => {
                    const id = `event-${e.type}`;
                    const showing = example === e.type;
                    return (
                        <li key={e.type} className="px-4 py-3">
                            <div className="flex items-start gap-3">
                                <Checkbox
                                    id={id}
                                    className="mt-0.5"
                                    checked={selected.has(e.type)}
                                    onCheckedChange={(on) =>
                                        onChange(
                                            toggleAll(
                                                selected,
                                                [e.type],
                                                on === true,
                                            ),
                                        )
                                    }
                                />
                                <Label
                                    htmlFor={id}
                                    className="grid min-w-0 flex-1 gap-0.5 font-normal"
                                >
                                    <span className="font-mono text-xs font-medium">
                                        {e.type}
                                    </span>
                                    <span className="text-sm text-muted-foreground">
                                        {eventDescription(t, e)}
                                    </span>
                                    {e.available === false && (
                                        <span className="text-xs text-amber-700 dark:text-amber-400">
                                            {t('webhooks.form.unavailable', {
                                                extension: e.extension ?? '',
                                            })}
                                        </span>
                                    )}
                                </Label>
                                {hasExample(e.type) && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="shrink-0 text-xs"
                                        aria-expanded={showing}
                                        aria-controls={`${id}-example`}
                                        onClick={() =>
                                            onExample(showing ? null : e.type)
                                        }
                                    >
                                        <ChevronDown
                                            className={cn(
                                                'transition-transform',
                                                showing && 'rotate-180',
                                            )}
                                        />
                                        <span className="hidden sm:inline">
                                            {showing
                                                ? t('webhooks.form.hideExample')
                                                : t('webhooks.form.example')}
                                        </span>
                                        <span className="sr-only sm:hidden">
                                            {t('webhooks.form.example')}
                                        </span>
                                    </Button>
                                )}
                            </div>
                            {showing && (
                                <ExamplePayload
                                    id={`${id}-example`}
                                    type={e.type}
                                />
                            )}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function ExamplePayload({ id, type }: { id: string; type: string }) {
    const t = useT();
    const json = exampleJSON(type);
    return (
        <figure
            id={id}
            className="relative mt-3 overflow-hidden rounded-lg border bg-muted/50"
        >
            <figcaption className="flex items-center justify-between border-b px-3 py-1.5 text-xs text-muted-foreground">
                {t('webhooks.form.examplePayloadOf', { type })}
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => copy(t, json)}
                >
                    <Copy /> {t('webhooks.form.copy')}
                </Button>
            </figcaption>
            <pre
                className="max-h-72 overflow-auto p-3 font-mono text-[11px] leading-relaxed"
                tabIndex={0}
            >
                {json}
            </pre>
        </figure>
    );
}

function SummaryStep({
    catalogue,
    v,
    setV,
    onEdit,
    endpoint,
    onRotate,
}: {
    catalogue: EventInfo[];
    v: Values;
    setV: React.Dispatch<React.SetStateAction<Values>>;
    onEdit: (s: Step) => void;
    endpoint?: Endpoint;
    onRotate?: () => void;
}) {
    const t = useT();
    const groups = groupEvents(catalogue, (e) => v.events.has(e.type));
    const row = (
        label: string,
        s: Step,
        children: React.ReactNode,
        testId?: string,
    ) => (
        <div className="grid gap-1 px-4 py-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-start sm:gap-4">
            <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">
                {label}
            </dt>
            <dd className="min-w-0" data-testid={testId}>
                {children}
            </dd>
            <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto justify-self-start p-0 text-xs sm:justify-self-end"
                onClick={() => onEdit(s)}
            >
                {t('common.edit')}
            </Button>
        </div>
    );
    return (
        <div className="space-y-6">
            <div className="space-y-2">
                <h3 className="text-sm font-semibold">
                    {t('webhooks.form.summaryTitle')}
                </h3>
                <dl className="divide-y rounded-xl border bg-card">
                    {row(
                        t('webhooks.form.summaryUrl'),
                        'address',
                        <span className="font-mono text-xs break-all">
                            {v.url.trim()}
                        </span>,
                        'webhook-summary-url',
                    )}
                    {row(
                        t('webhooks.form.summaryDescription'),
                        'address',
                        v.description.trim() ? (
                            <span className="text-sm">
                                {v.description.trim()}
                            </span>
                        ) : (
                            <span className="text-sm text-muted-foreground">
                                {t('webhooks.form.summaryNoDescription')}
                            </span>
                        ),
                    )}
                    {row(
                        t('webhooks.form.summaryEvents'),
                        'events',
                        groups.length === 0 ? (
                            <span className="text-sm text-destructive">
                                {t('webhooks.form.noneSelected')}
                            </span>
                        ) : (
                            <div className="space-y-2">
                                {groups.map((g) => (
                                    <div key={g.group}>
                                        <p className="mb-1 text-xs font-medium">
                                            {t(`webhooks.groups.${g.group}`)}
                                        </p>
                                        <div className="flex flex-wrap gap-1">
                                            {g.events.map((e) => (
                                                <Badge
                                                    key={e.type}
                                                    variant="outline"
                                                    className="font-mono text-[11px]"
                                                >
                                                    {e.type}
                                                </Badge>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ),
                        'webhook-summary-events',
                    )}
                </dl>
            </div>
            <label className="flex items-start justify-between gap-4 rounded-xl border bg-card px-4 py-3">
                <span className="grid gap-0.5">
                    <span className="text-sm font-medium">
                        {t('webhooks.fields.active')}
                    </span>
                    <span className="text-xs text-muted-foreground">
                        {t('webhooks.form.activeHint')}
                    </span>
                </span>
                <Switch
                    checked={v.active}
                    aria-label={t('webhooks.fields.active')}
                    onCheckedChange={(active) =>
                        setV((p) => ({ ...p, active }))
                    }
                />
            </label>
            {endpoint && (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
                        <div className="grid gap-0.5">
                            <span className="font-mono text-xs">
                                whsec_…{endpoint.secret_last4}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {t('webhooks.form.editSecret')}
                            </span>
                        </div>
                        {onRotate && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={onRotate}
                            >
                                <RotateCw /> {t('webhooks.form.rotate')}
                            </Button>
                        )}
                    </div>
                    <TestPanel endpointId={endpoint.id} />
                </>
            )}
        </div>
    );
}

type TestState =
    | { kind: 'idle' }
    | { kind: 'running' }
    | { kind: 'done'; delivery: Delivery }
    | { kind: 'timeout' };

const POLL_MS = 1_000;
const POLL_FOR_MS = 30_000;

/**
 * Sends a webhook.test event and shows the receiver's answer: the queued
 * delivery is polled until it leaves pending/delivering.
 */
export function TestPanel({ endpointId }: { endpointId: string }) {
    const t = useT();
    const { number: fmt } = useNumbers();
    const [state, setState] = useState<TestState>({ kind: 'idle' });
    const alive = useRef(true);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
        };
    }, []);

    const send = async () => {
        setState({ kind: 'running' });
        const r = await sendWebhookTestAction(endpointId, false);
        if (!notify(r)) {
            setState({ kind: 'idle' });
            return;
        }
        const id = r.data.id;
        const until = Date.now() + POLL_FOR_MS;
        while (alive.current && Date.now() < until) {
            await new Promise((res) => setTimeout(res, POLL_MS));
            const page = await loadWebhookDeliveries(
                endpointId,
                undefined,
                undefined,
            );
            if (!page.ok) continue;
            const d = page.data.deliveries.find((x) => x.id === id);
            if (d && !deliveryInFlight(d.status)) {
                if (alive.current) setState({ kind: 'done', delivery: d });
                return;
            }
        }
        if (alive.current) setState({ kind: 'timeout' });
    };

    const d = state.kind === 'done' ? state.delivery : null;
    const ok = d?.status === 'succeeded';
    return (
        <section
            className="space-y-3 rounded-xl border bg-card p-4"
            aria-labelledby="webhook-test-title"
            data-testid="webhook-test"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                    <h3
                        id="webhook-test-title"
                        className="flex items-center gap-2 text-sm font-semibold"
                    >
                        <Send className="size-4 text-primary" />
                        {t('webhooks.test.title')}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        {t('webhooks.test.intro')}
                    </p>
                </div>
                <Button
                    type="button"
                    variant={state.kind === 'idle' ? 'default' : 'outline'}
                    size="sm"
                    disabled={state.kind === 'running'}
                    onClick={() => void send()}
                >
                    {state.kind === 'running' ? (
                        <Spinner />
                    ) : state.kind === 'idle' ? (
                        <Send />
                    ) : (
                        <RotateCw />
                    )}
                    {state.kind === 'idle' || state.kind === 'running'
                        ? t('webhooks.test.send')
                        : t('webhooks.test.again')}
                </Button>
            </div>
            <div aria-live="polite">
                {state.kind === 'running' && (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Spinner /> {t('webhooks.test.sending')}
                    </p>
                )}
                {state.kind === 'timeout' && (
                    <Hint tone="info">{t('webhooks.test.timeout')}</Hint>
                )}
                {d && (
                    <div
                        data-testid="webhook-test-result"
                        data-status={d.status}
                        className={cn(
                            'space-y-3 rounded-lg border p-3',
                            ok
                                ? 'border-success/30 bg-success/10'
                                : 'border-destructive/30 bg-destructive/5',
                        )}
                    >
                        <p className="flex items-center gap-2 text-sm font-medium">
                            {ok ? (
                                <CheckCircle2 className="size-4 text-success" />
                            ) : (
                                <XCircle className="size-4 text-destructive" />
                            )}
                            {ok
                                ? t('webhooks.test.ok')
                                : d.status === 'retrying'
                                  ? t('webhooks.test.retrying')
                                  : t('webhooks.test.failed')}
                        </p>
                        <dl className="grid grid-cols-2 gap-3 text-sm">
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    {t('webhooks.test.status')}
                                </dt>
                                <dd
                                    className="font-mono tabular-nums"
                                    data-testid="webhook-test-status"
                                >
                                    {d.last_status_code != null
                                        ? `HTTP ${d.last_status_code}`
                                        : '—'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    {t('webhooks.test.latency')}
                                </dt>
                                <dd
                                    className="font-mono tabular-nums"
                                    data-testid="webhook-test-latency"
                                >
                                    {d.last_duration_ms != null
                                        ? `${fmt(d.last_duration_ms)} ms`
                                        : '—'}
                                </dd>
                            </div>
                        </dl>
                        {d.last_error && (
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    {t('webhooks.test.error')}
                                </p>
                                <p className="text-sm break-words text-destructive">
                                    {d.last_error}
                                </p>
                            </div>
                        )}
                        <div>
                            <p className="text-xs text-muted-foreground">
                                {t('webhooks.test.body')}
                            </p>
                            {d.last_response_body ? (
                                <pre
                                    className="mt-1 max-h-48 overflow-auto rounded-md bg-background/70 p-2 font-mono text-[11px] break-all whitespace-pre-wrap"
                                    data-testid="webhook-test-body"
                                >
                                    {excerpt(d.last_response_body)}
                                </pre>
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    {t('webhooks.test.noBody')}
                                </p>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}

/** The page's "Add endpoint" button and its create sheet. */
export function EndpointDialog({
    catalogue,
    partner = false,
}: {
    catalogue: EventInfo[];
    partner?: boolean;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    // A fresh form (and idempotency key) every time the sheet opens.
    const [generation, setGeneration] = useState(0);
    // The command palette's quick action links to ?new=1.
    const openFresh = useCallback((o: boolean) => {
        if (!o) return;
        setGeneration((g) => g + 1);
        setOpen(true);
    }, []);
    useOpenFromQuery(openFresh);
    return (
        <>
            <Button
                shortcut="n"
                onClick={() => {
                    setGeneration((g) => g + 1);
                    setOpen(true);
                }}
            >
                <Plus /> {t('webhooks.add.button')}
            </Button>
            <EndpointEditor
                key={generation}
                catalogue={catalogue}
                partner={partner}
                open={open}
                onOpenChange={setOpen}
            />
        </>
    );
}
