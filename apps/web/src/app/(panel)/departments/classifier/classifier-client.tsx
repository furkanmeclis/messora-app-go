'use client';

import { useId, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Copy, Loader2, Plug, RefreshCw } from 'lucide-react';
import { CodeBlock, useCopy } from '@/components/code-block';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { TableEmpty } from '@/components/table-empty';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { NumberField } from '@/components/ui/number-field';
import { Segmented } from '@/components/ui/segmented';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useNumbers, useT } from '@/i18n/client';
import { failureReason } from '@/lib/classifier-result';
import {
    contactFields,
    curlAnswer,
    curlRequest,
    exampleAnswer,
    exampleRequest,
    LIMITS,
    pretty,
    ROUTE_SCOPE,
    ROUTING_EVENT,
    runCommand,
    SAMPLE_FILES,
    SAMPLE_LABELS,
    SAMPLE_LANGUAGES,
    sampleDepartments,
    sampleService,
    type ClassifierMode,
    type SampleLanguage,
} from '@/lib/classifier-samples';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Row, Section } from '../../settings/section';
import {
    rotateClassifierSecretAction,
    saveClassifierAction,
    testClassifierAction,
} from '../actions';

type Classifier = Schemas['DepartmentClassifier'];
type Call = Schemas['DepartmentClassifierCall'];
type Department = Schemas['Department'];
type TestResult = Schemas['DepartmentClassifierTestResult'];

const STEPS = [
    'write',
    'address',
    'secret',
    'webhook',
    'test',
    'route',
] as const;
type StepKey = (typeof STEPS)[number];

const SAMPLE_TEXTS = ['returned', 'shipped', 'other'] as const;

const SIGNATURE_HEADER = 'Messora-Signature';

const formOf = (c: Classifier) => ({
    url: c.url,
    mode: c.mode as ClassifierMode,
    timeout: c.timeout_ms / 1000,
    wait: c.wait_seconds,
    send_phone: c.send_phone,
    fields: c.contact_fields.join(', '),
});
type Form = ReturnType<typeof formOf>;

/** Departments › Your own system: the setup in order, with examples built
 * from the form and the workspace's departments, and the call log. */
export function ClassifierClient({
    classifier,
    calls,
    departments,
    webhookAvailable,
    webhookReady,
    routingStep,
    apiBase,
}: {
    classifier: Classifier;
    calls: Call[];
    departments: Department[];
    webhookAvailable: boolean;
    /** Webhook mode's endpoint and API key; null when the user may not see. */
    webhookReady: { endpoint: boolean | null; key: boolean | null };
    /** The step's place in the routing order; null while it is off. */
    routingStep: number | null;
    apiBase: string;
}) {
    const t = useT();
    const ask = useConfirm();
    const router = useRouter();
    const formatTime = useFormatDateTime();
    const [server, setServer] = useState(classifier);
    const [f, setF] = useState(() => formOf(classifier));
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [secret, setSecret] = useState<string | null>(null);
    const [message, setMessage] = useState<string>(() =>
        t('departments.classifier.sampleTexts.returned'),
    );
    const [result, setResult] = useState<TestResult | null>(null);
    const [openedAt] = useState(() => Date.now());
    const [saving, startSave] = useTransition();
    const [rotating, startRotate] = useTransition();
    const [testing, startTest] = useTransition();
    const dirty = JSON.stringify(f) !== JSON.stringify(formOf(server));
    const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));

    const save = () =>
        startSave(async () => {
            const r = await saveClassifierAction({
                url: f.url.trim(),
                mode: f.mode,
                timeout_ms: Math.round(f.timeout * 1000),
                wait_seconds: f.wait,
                send_phone: f.send_phone,
                contact_fields: contactFields(f.fields),
            });
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setServer(r.data);
                setF(formOf(r.data));
            }
        });
    const rotate = () =>
        startRotate(async () => {
            if (
                server.secret_set &&
                !(await ask({
                    title: t('departments.classifier.rotate'),
                    description: t('departments.classifier.rotateHint', {
                        hours: LIMITS.overlapHours,
                    }),
                }))
            )
                return;
            const r = await rotateClassifierSecretAction();
            if (notify(r)) {
                setSecret(r.data.secret);
                setServer(r.data.classifier);
            }
        });
    const test = () =>
        startTest(async () => {
            const r = await testClassifierAction({ text: message });
            if (notify(r)) {
                setResult(r.data);
                // The test is in the call log now.
                router.refresh();
            }
        });

    // A usable answer proves the service; an unknown department is one.
    const answered = calls.some(
        (c) => c.outcome === 'ok' || c.outcome === 'unknown_department',
    );
    const done: Record<StepKey, boolean> = {
        write: answered || result?.outcome === 'ok',
        address: server.url !== '',
        secret: server.secret_set,
        webhook: webhookReady.endpoint === true && webhookReady.key === true,
        test:
            result?.outcome === 'ok' ||
            calls.some((c) => c.test && c.outcome === 'ok'),
        route: routingStep !== null,
    };
    const steps = STEPS.filter((s) => s !== 'webhook' || f.mode === 'webhook');
    const number = (s: StepKey) => steps.indexOf(s) + 1;
    const heading = (s: StepKey) =>
        `${number(s)}. ${t(`departments.classifier.steps.${s}`)}`;
    const form = {
        dirty,
        saving,
        onSave: save,
        onReset: () => {
            setF(formOf(server));
            setErrors({});
        },
    };
    const paused =
        server.breaker_open_until !== null &&
        Date.parse(server.breaker_open_until) > openedAt;

    return (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
            <Checklist
                steps={steps.map((s) => ({
                    key: s,
                    label: t(`departments.classifier.steps.${s}`),
                    done: done[s],
                }))}
            />
            <div className="min-w-0 space-y-6 xl:col-start-1 xl:row-start-1">
                {paused && (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {t('departments.classifier.paused', {
                                count: LIMITS.breakerFailures,
                                time: formatTime(server.breaker_open_until),
                            })}
                        </AlertDescription>
                    </Alert>
                )}
                <Section
                    id="write"
                    title={heading('write')}
                    {...(server.url ? form : {})}
                >
                    <WriteStep
                        f={f}
                        set={set}
                        departments={departments}
                        webhookAvailable={webhookAvailable}
                        modeError={errors.mode}
                        fieldsError={errors.contact_fields}
                        unsaved={!server.url}
                        apiBase={apiBase}
                    />
                </Section>
                <Section id="address" title={heading('address')} {...form}>
                    <AddressStep f={f} set={set} errors={errors} />
                </Section>
                <Section
                    id="secret"
                    title={heading('secret')}
                    description={t('departments.classifier.secretHint')}
                >
                    {secret ? (
                        <NewSecret secret={secret} />
                    ) : (
                        server.secret_preview && (
                            <code className="block text-sm text-muted-foreground">
                                ••••••••{server.secret_preview}
                            </code>
                        )
                    )}
                    <Button
                        variant="outline"
                        disabled={rotating}
                        onClick={rotate}
                    >
                        <RefreshCw />
                        {server.secret_set
                            ? t('departments.classifier.rotate')
                            : t('departments.classifier.create')}
                    </Button>
                </Section>
                {f.mode === 'webhook' && (
                    <Section
                        id="webhook"
                        title={heading('webhook')}
                        description={t('departments.classifier.webhookHint')}
                    >
                        <Need
                            done={webhookReady.endpoint}
                            title={t('departments.classifier.endpoint', {
                                event: ROUTING_EVENT,
                            })}
                            hint={t('departments.classifier.endpointHint')}
                            href="/settings/webhooks"
                            link={t('departments.classifier.openWebhooks')}
                        />
                        <Need
                            done={webhookReady.key}
                            title={t('departments.classifier.key', {
                                scope: ROUTE_SCOPE,
                            })}
                            hint={t('departments.classifier.keyHint')}
                            href="/settings/api-keys"
                            link={t('departments.classifier.openKeys')}
                        />
                    </Section>
                )}
                <Section
                    id="test"
                    title={heading('test')}
                    description={t('departments.classifier.testHint')}
                >
                    <TestStep
                        message={message}
                        setMessage={setMessage}
                        webhook={server.mode === 'webhook'}
                        dirty={dirty}
                        ready={server.url !== '' && server.secret_set}
                        running={testing}
                        onRun={test}
                        result={result}
                        timeout={server.timeout_ms / 1000}
                        departments={departments}
                    />
                </Section>
                <Section id="route" title={heading('route')}>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <p className="min-w-0 flex-1 basis-64 text-sm">
                            {routingStep !== null
                                ? t('departments.classifier.routeOn', {
                                      n: routingStep,
                                  })
                                : t('departments.classifier.routeOff', {
                                      step: t(
                                          'departments.routing.methods.external',
                                      ),
                                  })}
                        </p>
                        <Button
                            variant={
                                routingStep === null ? 'default' : 'outline'
                            }
                            size="sm"
                            asChild
                        >
                            <Link href="/departments/routing">
                                {t('departments.classifier.openRouting')}
                            </Link>
                        </Button>
                    </div>
                </Section>
                <CallLog calls={calls} departments={departments} />
            </div>
        </div>
    );
}

/** The setup steps with their state; each leads to its section. */
function Checklist({
    steps,
}: {
    steps: { key: StepKey; label: string; done: boolean }[];
}) {
    const t = useT();
    return (
        <nav
            aria-label={t('departments.classifier.setup')}
            className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs xl:sticky xl:top-20 xl:col-start-2"
            data-testid="classifier-steps"
        >
            <h2 className="font-semibold tracking-tight">
                {t('departments.classifier.setup')}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
                {t('departments.classifier.progress', {
                    done: steps.filter((s) => s.done).length,
                    total: steps.length,
                })}
            </p>
            <ol className="mt-3 grid gap-1 sm:grid-cols-2 xl:grid-cols-1">
                {steps.map((s, i) => (
                    <li key={s.key}>
                        <a
                            href={`#${s.key}`}
                            className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums',
                                    s.done
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'text-muted-foreground',
                                )}
                            >
                                {s.done ? (
                                    <Check className="size-3.5" />
                                ) : (
                                    i + 1
                                )}
                            </span>
                            <span className="min-w-0">{s.label}</span>
                            <span className="sr-only">
                                {s.done
                                    ? t('departments.classifier.stepDone')
                                    : t('departments.classifier.stepOpen')}
                            </span>
                        </a>
                    </li>
                ))}
            </ol>
        </nav>
    );
}

function Heading({ children }: { children: React.ReactNode }) {
    return <h3 className="text-sm font-semibold">{children}</h3>;
}

function Note({ children }: { children: React.ReactNode }) {
    return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** The fields of an example, each with what it means. */
function FieldList({ items }: { items: [name: string, text: string][] }) {
    return (
        <dl className="divide-y text-sm">
            {items.map(([name, text]) => (
                <div key={name} className="space-y-0.5 py-2 first:pt-0">
                    <dt>
                        <code className="font-mono text-xs font-medium break-all">
                            {name}
                        </code>
                    </dt>
                    <dd className="text-muted-foreground">{text}</dd>
                </div>
            ))}
        </dl>
    );
}

/** What is sent, what to answer, and a service that does it. */
function WriteStep({
    f,
    set,
    departments,
    webhookAvailable,
    modeError,
    fieldsError,
    unsaved,
    apiBase,
}: {
    f: Form;
    set: (p: Partial<Form>) => void;
    departments: Department[];
    webhookAvailable: boolean;
    modeError?: string;
    fieldsError?: string;
    /** No address yet: the settings wait for step 2. */
    unsaved: boolean;
    apiBase: string;
}) {
    const t = useT();
    const id = useId();
    const [language, setLanguage] = useState<SampleLanguage>('node');
    const { mode } = f;
    const webhook = mode === 'webhook';
    const chosen = sampleDepartments(departments);
    const code = chosen?.returns.code ?? '';
    const input = {
        text: t('departments.classifier.sampleTexts.returned'),
        sendPhone: f.send_phone,
        fields: contactFields(f.fields),
        waitSeconds: f.wait,
        departments,
    };
    const inData = (name: string) => (webhook ? `data.${name}` : name);
    const field = (name: string, text: string): [string, string] => [
        inData(name),
        text,
    ];
    return (
        <>
            <div className="space-y-2">
                <Heading>{t('departments.classifier.mode')}</Heading>
                <RadioCards
                    className="sm:grid-cols-2"
                    value={mode}
                    aria-label={t('departments.classifier.mode')}
                    onValueChange={(v) => set({ mode: v as ClassifierMode })}
                >
                    {(['direct', 'webhook'] as const).map((m) => (
                        <RadioCard
                            key={m}
                            value={m}
                            disabled={
                                m === 'webhook' && !webhookAvailable && !webhook
                            }
                        >
                            <span className="block font-medium">
                                {t(`departments.classifier.modes.${m}`)}
                            </span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                                {t(`departments.classifier.modeHints.${m}`)}
                            </span>
                        </RadioCard>
                    ))}
                </RadioCards>
                {!webhookAvailable && (
                    <p className="text-xs text-muted-foreground">
                        {t('departments.classifier.webhookUnavailable')}
                    </p>
                )}
                {modeError && (
                    <p role="alert" className="text-sm text-destructive">
                        {modeError}
                    </p>
                )}
            </div>

            <div className="space-y-4">
                <div className="space-y-1">
                    <Heading>{t('departments.classifier.request')}</Heading>
                    <Note>
                        {t(`departments.classifier.requestHint.${mode}`, {
                            event: ROUTING_EVENT,
                        })}
                    </Note>
                </div>
                <label className="flex items-center justify-between gap-4 rounded-xl border p-3 text-sm">
                    {t('departments.classifier.sendPhone')}
                    <Switch
                        checked={f.send_phone}
                        onCheckedChange={(on) => set({ send_phone: on })}
                    />
                </label>
                <Row
                    label={t('departments.classifier.sendFields')}
                    htmlFor={`${id}-fields`}
                    hint={t('departments.classifier.sendFieldsHint')}
                >
                    <Input
                        id={`${id}-fields`}
                        value={f.fields}
                        placeholder="customer_no"
                        aria-invalid={!!fieldsError}
                        onChange={(e) => set({ fields: e.target.value })}
                    />
                    {fieldsError && (
                        <p role="alert" className="text-sm text-destructive">
                            {fieldsError}
                        </p>
                    )}
                </Row>
                {unsaved && (
                    <Note>{t('departments.classifier.savedWithAddress')}</Note>
                )}
                <CodeBlock
                    caption={
                        webhook
                            ? t('departments.classifier.exampleEvent')
                            : t('departments.classifier.exampleRequest')
                    }
                    code={pretty(exampleRequest({ mode, ...input }))}
                />
                <FieldList
                    items={[
                        field(
                            'messages',
                            t('departments.classifier.fields.messages', {
                                count: LIMITS.messages,
                            }),
                        ),
                        field(
                            'conversation',
                            t('departments.classifier.fields.conversation'),
                        ),
                        field(
                            'contact',
                            t('departments.classifier.fields.contact'),
                        ),
                        field(
                            'previous_departments',
                            t('departments.classifier.fields.previous', {
                                count: LIMITS.previousDepartments,
                            }),
                        ),
                        field(
                            'departments',
                            t('departments.classifier.fields.departments'),
                        ),
                        ...(webhook
                            ? [
                                  field(
                                      'answer_before',
                                      t('departments.classifier.fields.before'),
                                  ),
                              ]
                            : []),
                    ]}
                />
                <Note>
                    {t('departments.classifier.signature', {
                        header: SIGNATURE_HEADER,
                    })}
                </Note>
            </div>

            <div className="space-y-4">
                <div className="space-y-1">
                    <Heading>{t('departments.classifier.reply')}</Heading>
                    <Note>
                        {t(`departments.classifier.replyHint.${mode}`, {
                            size: LIMITS.responseKB,
                        })}
                    </Note>
                </div>
                <CodeBlock
                    caption={t('departments.classifier.exampleAnswer')}
                    code={pretty(exampleAnswer(code))}
                />
                {webhook && (
                    <CodeBlock
                        caption={t('departments.classifier.curlAnswer')}
                        code={curlAnswer(apiBase, code)}
                    />
                )}
                <FieldList
                    items={[
                        [
                            'department',
                            t('departments.classifier.answerFields.department'),
                        ],
                        [
                            'assignee',
                            t('departments.classifier.answerFields.assignee'),
                        ],
                        [
                            'note',
                            t('departments.classifier.answerFields.note', {
                                count: LIMITS.noteCharacters,
                            }),
                        ],
                    ]}
                />
                <Codes departments={departments} />
            </div>

            <div className="space-y-4">
                <div className="space-y-1">
                    <Heading>{t('departments.classifier.code')}</Heading>
                    <Note>
                        {t('departments.classifier.codeHint')}
                        {webhook &&
                            ` ${t('departments.classifier.codeWebhook')}`}
                    </Note>
                </div>
                <Segmented
                    aria-label={t('departments.classifier.language')}
                    value={language}
                    onValueChange={setLanguage}
                    options={SAMPLE_LANGUAGES.map((l) => ({
                        value: l,
                        label: SAMPLE_LABELS[l],
                    }))}
                />
                <CodeBlock
                    caption={SAMPLE_FILES[language]}
                    code={sampleService(language, mode, {
                        returns: code,
                        rest: chosen?.rest.code ?? '',
                        apiBase,
                    })}
                />
                <CodeBlock
                    caption={t('departments.classifier.start')}
                    code={runCommand(language, mode)}
                />
                <CodeBlock
                    caption={t('departments.classifier.curlRequest')}
                    code={curlRequest(
                        'http://localhost:8080',
                        exampleRequest({ ...input, mode: 'direct' }),
                    )}
                />
            </div>
        </>
    );
}

/** The department codes an answer may name; each copies itself. */
function Codes({ departments }: { departments: Department[] }) {
    const t = useT();
    const copy = useCopy();
    return (
        <div className="space-y-2">
            <Heading>{t('departments.classifier.codes')}</Heading>
            <p className="text-xs text-muted-foreground">
                {t('departments.classifier.codesHint')}
            </p>
            <ul className="divide-y rounded-lg border px-3 text-sm">
                {departments.map((d) => (
                    <li
                        key={d.id}
                        className="flex items-center justify-between gap-3 py-2"
                    >
                        <span className="min-w-0 truncate">{d.name}</span>
                        <button
                            type="button"
                            aria-label={t('departments.classifier.copyCode', {
                                code: d.code,
                            })}
                            className="inline-flex min-w-0 items-center gap-1.5 rounded-md bg-muted px-2 py-1 font-mono text-xs break-all outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => copy(d.code)}
                        >
                            {d.code}
                            <Copy className="size-3 shrink-0 text-muted-foreground" />
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** The address, how long to wait, and what happens on a failure. */
function AddressStep({
    f,
    set,
    errors,
}: {
    f: Form;
    set: (p: Partial<Form>) => void;
    errors: Record<string, string>;
}) {
    const t = useT();
    const id = useId();
    const numbers = useNumbers();
    const rule = 'departments.classifier.failureRules';
    return (
        <>
            <Row
                label={t('departments.classifier.address')}
                htmlFor={`${id}-url`}
                hint={t(`departments.classifier.addressHint.${f.mode}`)}
            >
                <Input
                    id={`${id}-url`}
                    type="url"
                    value={f.url}
                    maxLength={2048}
                    placeholder="https://crm.example.com/messora/route"
                    aria-invalid={!!errors.url}
                    onChange={(e) => set({ url: e.target.value })}
                />
                {errors.url && (
                    <p role="alert" className="text-sm text-destructive">
                        {errors.url}
                    </p>
                )}
            </Row>
            {f.mode === 'direct' ? (
                <Row label={t('departments.classifier.timeout')}>
                    <div className="flex items-center gap-3">
                        <Slider
                            className="max-w-64"
                            min={0.5}
                            max={5}
                            step={0.5}
                            aria-label={t('departments.classifier.timeout')}
                            value={[f.timeout]}
                            onValueChange={([v]) =>
                                set({ timeout: v ?? f.timeout })
                            }
                        />
                        <span className="text-sm whitespace-nowrap tabular-nums">
                            {t('departments.classifier.seconds', {
                                n: numbers.number(f.timeout),
                            })}
                        </span>
                    </div>
                </Row>
            ) : (
                <Row
                    label={t('departments.classifier.wait')}
                    htmlFor={`${id}-wait`}
                >
                    <NumberField
                        id={`${id}-wait`}
                        className="w-36"
                        min={10}
                        max={300}
                        value={f.wait}
                        onValueChange={(n) => set({ wait: n ?? 60 })}
                    />
                </Row>
            )}
            <div className="space-y-2">
                <Heading>{t('departments.classifier.failures')}</Heading>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                    {f.mode === 'direct' ? (
                        <>
                            <li>{t(`${rule}.next`)}</li>
                            <li>
                                {t(`${rule}.pause`, {
                                    count: LIMITS.breakerFailures,
                                    minutes: LIMITS.breakerMinutes,
                                })}
                            </li>
                        </>
                    ) : (
                        <>
                            <li>{t(`${rule}.late`)}</li>
                            <li>{t(`${rule}.unknown`)}</li>
                            <li>
                                {t(`${rule}.reply`, {
                                    seconds: LIMITS.replyCapSeconds,
                                })}
                            </li>
                        </>
                    )}
                    <li>{t(`${rule}.fallback`)}</li>
                </ul>
            </div>
        </>
    );
}

/** A new secret, shown once. */
function NewSecret({ secret }: { secret: string }) {
    const t = useT();
    const copy = useCopy();
    return (
        <Alert>
            <AlertDescription className="space-y-2">
                <p>{t('departments.classifier.secretNew')}</p>
                <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 rounded bg-muted px-2 py-1 text-xs break-all">
                        {secret}
                    </code>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copy(secret)}
                    >
                        <Copy /> {t('common.copy')}
                    </Button>
                </div>
            </AlertDescription>
        </Alert>
    );
}

/** Something webhook mode needs from another page. */
function Need({
    done,
    title,
    hint,
    href,
    link,
}: {
    done: boolean | null;
    title: string;
    hint: string;
    href: string;
    link: string;
}) {
    const t = useT();
    return (
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-64 space-y-1">
                <p className="text-sm font-medium break-words">
                    {title}{' '}
                    {done !== null && (
                        <Badge variant={done ? 'secondary' : 'outline'}>
                            {done
                                ? t('departments.classifier.stepDone')
                                : t('departments.classifier.stepOpen')}
                        </Badge>
                    )}
                </p>
                <p className="text-xs text-muted-foreground">{hint}</p>
            </div>
            {done !== null && (
                <Button variant="outline" size="sm" asChild>
                    <Link href={href}>{link}</Link>
                </Button>
            )}
        </div>
    );
}

/** A sample message to the saved address, and what came back. */
function TestStep({
    message,
    setMessage,
    webhook,
    dirty,
    ready,
    running,
    onRun,
    result,
    timeout,
    departments,
}: {
    message: string;
    setMessage: (text: string) => void;
    webhook: boolean;
    dirty: boolean;
    ready: boolean;
    running: boolean;
    onRun: () => void;
    result: TestResult | null;
    /** The saved wait in seconds. */
    timeout: number;
    departments: Department[];
}) {
    const t = useT();
    const id = useId();
    return (
        <>
            {webhook && <Note>{t('departments.classifier.testWebhook')}</Note>}
            <div className="space-y-2">
                <Heading>{t('departments.classifier.samples')}</Heading>
                <div className="flex flex-wrap gap-2">
                    {SAMPLE_TEXTS.map((s) => {
                        const text = t(
                            `departments.classifier.sampleTexts.${s}`,
                        );
                        return (
                            <Button
                                key={s}
                                variant="outline"
                                size="sm"
                                className="h-auto min-h-8 max-w-full py-1 text-left whitespace-normal aria-pressed:border-primary aria-pressed:bg-accent"
                                aria-pressed={message === text}
                                onClick={() => setMessage(text)}
                            >
                                {text}
                            </Button>
                        );
                    })}
                </div>
            </div>
            <Row
                label={t('departments.classifier.sample')}
                htmlFor={`${id}-text`}
            >
                <Textarea
                    id={`${id}-text`}
                    value={message}
                    maxLength={1000}
                    rows={2}
                    onChange={(e) => setMessage(e.target.value)}
                />
            </Row>
            <div>
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        disabled={running || !message.trim() || !ready}
                        onClick={onRun}
                    >
                        {running && <Loader2 className="animate-spin" />}
                        {t('departments.classifier.run')}
                    </Button>
                    {(!ready || dirty) && (
                        <p className="min-w-0 flex-1 basis-48 text-sm text-muted-foreground">
                            {ready
                                ? t('departments.classifier.testDirty')
                                : t('departments.classifier.testNeeds')}
                        </p>
                    )}
                </div>
                <div aria-live="polite">
                    {result && (
                        <div className="mt-6">
                            <Result
                                result={result}
                                timeout={timeout}
                                departments={departments}
                            />
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}

function Result({
    result: r,
    timeout,
    departments,
}: {
    result: TestResult;
    timeout: number;
    departments: Department[];
}) {
    const t = useT();
    const numbers = useNumbers();
    const reason = failureReason(r);
    return (
        <div className="space-y-4" data-testid="classifier-test-result">
            <div className="space-y-2 rounded-xl border p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <Outcome outcome={r.outcome} />
                    <span className="text-xs text-muted-foreground tabular-nums">
                        {t('departments.classifier.duration', {
                            ms: numbers.number(r.latency_ms),
                        })}
                        {r.http_status !== null &&
                            ` · ${t('departments.classifier.status', { status: r.http_status })}`}
                    </span>
                </div>
                <p className="text-sm font-medium">
                    {r.department
                        ? t('departments.classifier.testOk', {
                              name: r.department.name,
                          })
                        : t('departments.classifier.testFailed')}
                </p>
                {reason && (
                    <p className="text-sm break-words">
                        {t(`departments.classifier.fixes.${reason}`, {
                            seconds: numbers.number(timeout),
                            status: r.http_status ?? '',
                            size: LIMITS.responseKB,
                            code: r.answer?.department ?? '',
                            codes: departments.map((d) => d.code).join(', '),
                        })}
                    </p>
                )}
            </div>
            <CodeBlock
                caption={t('departments.classifier.sent')}
                code={`${SIGNATURE_HEADER}: ${r.request_signature}\n\n${prettyBody(r.request_body)}`}
            />
            {r.response_body !== null && (
                <CodeBlock
                    caption={t('departments.classifier.received')}
                    code={prettyBody(r.response_body)}
                />
            )}
        </div>
    );
}

/** JSON indented; anything else as it came. */
function prettyBody(raw: string): string {
    try {
        return pretty(JSON.parse(raw));
    } catch {
        return raw;
    }
}

function Outcome({ outcome }: { outcome: Call['outcome'] }) {
    const t = useT();
    return (
        <Badge variant={outcome === 'ok' ? 'secondary' : 'destructive'}>
            {t(`departments.classifier.outcomes.${outcome}`)}
        </Badge>
    );
}

/** The latest calls: when, how, the outcome and the department. */
function CallLog({
    calls,
    departments,
}: {
    calls: Call[];
    departments: Department[];
}) {
    const t = useT();
    const numbers = useNumbers();
    const formatTime = useFormatDateTime();
    const names = new Map(departments.map((d) => [d.id, d.name]));
    return (
        <Section
            id="calls"
            title={t('departments.classifier.calls')}
            description={t('departments.classifier.callsHint')}
        >
            {calls.length === 0 ? (
                <TableEmpty
                    icon={Plug}
                    title={t('departments.classifier.noCalls')}
                    hint={t('departments.classifier.noCallsHint')}
                />
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>
                                {t('departments.classifier.time')}
                            </TableHead>
                            <TableHead className="hidden md:table-cell">
                                {t('departments.classifier.way')}
                            </TableHead>
                            <TableHead>
                                {t('departments.classifier.result')}
                            </TableHead>
                            <TableHead className="hidden text-right md:table-cell">
                                {t('departments.classifier.durationHead')}
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {calls.map((c) => {
                            const ms = t('departments.classifier.duration', {
                                ms: numbers.number(c.latency_ms),
                            });
                            const mode = t(
                                `departments.classifier.modes.${c.mode}`,
                            );
                            return (
                                <TableRow key={c.id}>
                                    <TableCell className="align-top text-xs whitespace-normal text-muted-foreground">
                                        {formatTime(c.created_at)}
                                        <span className="block md:hidden">
                                            {mode} · {ms}
                                        </span>
                                    </TableCell>
                                    <TableCell className="hidden align-top md:table-cell">
                                        {mode}
                                    </TableCell>
                                    <TableCell className="align-top whitespace-normal">
                                        <span className="flex flex-wrap items-center gap-1.5">
                                            <Outcome outcome={c.outcome} />
                                            {c.test && (
                                                <Badge variant="outline">
                                                    {t(
                                                        'departments.classifier.testCall',
                                                    )}
                                                </Badge>
                                            )}
                                            {c.department_id && (
                                                <span>
                                                    {names.get(
                                                        c.department_id,
                                                    ) ?? '—'}
                                                </span>
                                            )}
                                        </span>
                                    </TableCell>
                                    <TableCell className="hidden text-right align-top tabular-nums md:table-cell">
                                        {ms}
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            )}
        </Section>
    );
}
