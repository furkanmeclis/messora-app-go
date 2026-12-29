'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, Info, RotateCcw, Sparkles, TriangleAlert } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { HelpLink } from '@/components/help-link';
import { notify } from '@/components/notify';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NumberField } from '@/components/ui/number-field';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { fold } from '@/i18n/text';
import { useT } from '@/i18n/client';
import {
    autoReplyReasons,
    clampSignals,
    inputOf,
    signalsOn,
    type AutoReplies,
    type AutoReplyDetection,
    type AutoReplySettings,
} from '@/lib/auto-replies';
import type { Schemas } from '@/lib/types';
import { TagsInput } from '../../contacts/tags-input';
import { Row, Section } from '../section';
import {
    previewAutoRepliesAction,
    recountAutoRepliesAction,
    resetAutoRepliesAction,
    saveAutoRepliesAction,
} from './actions';
import { PhraseEditor } from './phrase-editor';

type Tag = Schemas['Tag'];
type Preview = Schemas['AutoReplyPreview'];

const ALL = 'all';
const MODES = [
    { value: 'off', key: 'off' },
    { value: 'label', key: 'onlyLabel' },
    { value: 'apply', key: 'apply' },
] as const;
const EFFECTS = ['unread', 'notifications', 'campaign', 'automation'] as const;

/** A signal or an effect that can be switched on. */
function Choice({
    title,
    hint,
    checked,
    disabled,
    onChange,
    testId,
    children,
}: {
    title: string;
    hint: string;
    checked: boolean;
    disabled: boolean;
    onChange: (on: boolean) => void;
    testId: string;
    children?: React.ReactNode;
}) {
    return (
        <div className="space-y-3 py-3 first:pt-0 last:pb-0">
            <label className="flex items-start justify-between gap-4 text-sm">
                <span className="min-w-0">
                    <span className="block font-medium">{title}</span>
                    <span className="mt-0.5 block text-muted-foreground">
                        {hint}
                    </span>
                </span>
                <Switch
                    checked={checked}
                    disabled={disabled}
                    onCheckedChange={onChange}
                    data-testid={testId}
                />
            </label>
            {checked && children}
        </div>
    );
}

function FieldError({ text }: { text?: string }) {
    return text ? (
        <p role="alert" className="text-sm text-destructive">
            {text}
        </p>
    ) : null;
}

/** Settings › Automatic replies, of the workspace or of one number. */
export function AutoRepliesForm({
    settings,
    number,
    numbers,
    tags,
    readOnly,
}: {
    settings: AutoReplies;
    /** The number the settings are for; null for the workspace's. */
    number: string | null;
    numbers: { id: string; label: string }[];
    /** Null without the permission to see tags. */
    tags: Tag[] | null;
    readOnly: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const [server, setServer] = useState(settings);
    const [v, setV] = useState(() => inputOf(settings));
    // A tag that is made when the settings are saved.
    const [newTag, setNewTag] = useState<string | null>(null);
    const [tagOn, setTagOn] = useState(!!settings.effects.tag_id);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, start] = useTransition();
    const d = v.detection;
    const e = v.effects;
    const dirty =
        !!newTag || JSON.stringify(v) !== JSON.stringify(inputOf(server));

    const detect = (p: Partial<AutoReplyDetection>) =>
        setV((x) => ({
            ...x,
            detection: clampSignals({ ...x.detection, ...p }),
        }));
    const effect = (p: Partial<AutoReplySettings['effects']>) =>
        setV((x) => ({ ...x, effects: { ...x.effects, ...p } }));
    const load = (s: AutoReplies) => {
        setServer(s);
        setV(inputOf(s));
        setNewTag(null);
        setTagOn(!!s.effects.tag_id);
        setErrors({});
    };
    const save = () =>
        start(async () => {
            const r = await saveAutoRepliesAction(
                number,
                v,
                newTag ?? undefined,
            );
            if (!r.ok) setErrors(r.fieldErrors ?? {});
            if (notify(r)) {
                load(r.data);
                router.refresh();
            }
        });
    const reset = async () => {
        if (
            !number ||
            !(await ask({
                title: t('autoReplies.scope.reset'),
                description: t('autoReplies.scope.resetConfirm'),
                confirmLabel: t('autoReplies.scope.reset'),
            }))
        )
            return;
        start(async () => {
            if (notify(await resetAutoRepliesAction(number))) router.refresh();
        });
    };

    const tag = tags?.find((x) => x.id === e.tag_id);
    const tagNames = newTag ? [newTag] : tag ? [tag.name] : [];
    const chooseTag = (names: string[]) => {
        const name = names[0];
        const known = name
            ? tags?.find((x) => fold(x.name) === fold(name))
            : undefined;
        effect({ tag_id: known?.id ?? null });
        setNewTag(name && !known ? name : null);
    };
    const on = signalsOn(d);
    const off = v.mode === 'off';

    const seconds = (k: 'min_seconds' | 'max_seconds', label: string) => (
        <div className="grid gap-1.5">
            <span className="text-xs text-muted-foreground" aria-hidden>
                {label}
            </span>
            <NumberField
                className="w-32"
                min={0}
                max={60}
                value={d.timing[k]}
                disabled={readOnly}
                aria-label={label}
                aria-invalid={!!errors[`detection.timing.${k}`] || undefined}
                onValueChange={(x) =>
                    detect({ timing: { ...d.timing, [k]: x ?? 0 } })
                }
            />
            <FieldError text={errors[`detection.timing.${k}`]} />
        </div>
    );

    return (
        <div className="space-y-6">
            <Alert role="note" data-testid="auto-replies-notice">
                <Info aria-hidden />
                <AlertTitle>{t('autoReplies.notice.title')}</AlertTitle>
                <AlertDescription>
                    <p>{t('autoReplies.notice.text')}</p>
                    <HelpLink article="automatic-replies" />
                </AlertDescription>
            </Alert>

            {numbers.length > 1 && (
                <div className="space-y-2">
                    <label
                        htmlFor="auto-replies-scope"
                        className="text-sm font-medium"
                    >
                        {t('autoReplies.scope.label')}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                        <Select
                            value={number ?? ALL}
                            onValueChange={(x) =>
                                router.push(
                                    x === ALL
                                        ? '/settings/auto-replies'
                                        : `/settings/auto-replies?number=${x}`,
                                )
                            }
                        >
                            <SelectTrigger
                                id="auto-replies-scope"
                                className="w-full sm:w-96"
                                data-testid="auto-replies-scope"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL}>
                                    {t('autoReplies.scope.all')}
                                </SelectItem>
                                {numbers.map((n) => (
                                    <SelectItem key={n.id} value={n.id}>
                                        {n.label}
                                        {server.overridden_numbers.includes(
                                            n.id,
                                        ) && ` (${t('autoReplies.scope.own')})`}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {server.overridden && !readOnly && (
                            <Button
                                variant="outline"
                                disabled={saving}
                                onClick={() => void reset()}
                                data-testid="auto-replies-reset"
                            >
                                <RotateCcw />
                                {t('autoReplies.scope.reset')}
                            </Button>
                        )}
                    </div>
                    {number && (
                        <p className="text-sm text-muted-foreground">
                            {t(
                                server.overridden
                                    ? 'autoReplies.scope.overridden'
                                    : 'autoReplies.scope.shared',
                            )}
                        </p>
                    )}
                </div>
            )}

            <Section
                title={t('autoReplies.title')}
                description={t('autoReplies.description')}
                readOnly={readOnly}
                dirty={dirty}
                saving={saving}
                onSave={save}
                onReset={() => load(server)}
            >
                <Row label={t('autoReplies.mode.label')}>
                    <RadioCards
                        aria-label={t('autoReplies.mode.label')}
                        value={v.mode}
                        disabled={readOnly}
                        onValueChange={(x) =>
                            setV((p) => ({
                                ...p,
                                mode: x as AutoReplySettings['mode'],
                            }))
                        }
                        className="sm:grid-cols-3"
                    >
                        {MODES.map((m) => (
                            <RadioCard
                                key={m.value}
                                value={m.value}
                                data-testid={`auto-replies-mode-${m.value}`}
                            >
                                <span className="block font-medium">
                                    {t(`autoReplies.mode.${m.key}.title`)}
                                </span>
                                <span className="mt-0.5 block text-xs text-muted-foreground">
                                    {t(`autoReplies.mode.${m.key}.hint`)}
                                </span>
                            </RadioCard>
                        ))}
                    </RadioCards>
                    <FieldError text={errors.mode} />
                </Row>

                {v.mode === 'apply' && (
                    <>
                        <Separator />
                        <Row
                            label={t('autoReplies.effects.title')}
                            hint={t('autoReplies.effects.hint')}
                        >
                            <div className="divide-y rounded-xl border p-4">
                                {EFFECTS.map((k) => (
                                    <Choice
                                        key={k}
                                        title={t(
                                            `autoReplies.effects.${k}.title`,
                                        )}
                                        hint={t(
                                            `autoReplies.effects.${k}.hint`,
                                        )}
                                        checked={e[k]}
                                        disabled={readOnly}
                                        onChange={(x) => effect({ [k]: x })}
                                        testId={`auto-replies-effect-${k}`}
                                    />
                                ))}
                                <Choice
                                    title={t('autoReplies.effects.tag.title')}
                                    hint={t('autoReplies.effects.tag.hint')}
                                    checked={tagOn}
                                    disabled={readOnly || !tags}
                                    onChange={(x) => {
                                        setTagOn(x);
                                        if (!x) chooseTag([]);
                                    }}
                                    testId="auto-replies-effect-tag"
                                >
                                    {tags && (
                                        <TagsInput
                                            aria-label={t(
                                                'autoReplies.effects.tag.title',
                                            )}
                                            value={tagNames}
                                            onChange={chooseTag}
                                            suggestions={tags}
                                            max={1}
                                            disabled={readOnly}
                                            invalid={!!errors['effects.tag_id']}
                                        />
                                    )}
                                    <FieldError
                                        text={
                                            errors['effects.tag_id'] ??
                                            errors.name
                                        }
                                    />
                                </Choice>
                                {!tags && (
                                    <p className="pt-3 text-xs text-muted-foreground">
                                        {t('autoReplies.effects.tag.noAccess')}
                                    </p>
                                )}
                            </div>
                            <FieldError text={errors.effects} />
                        </Row>
                    </>
                )}

                {!off && (
                    <>
                        <Separator />
                        <Row
                            label={t('autoReplies.detection.title')}
                            hint={t('autoReplies.detection.hint')}
                        >
                            <div className="divide-y rounded-xl border p-4">
                                <Choice
                                    title={t(
                                        'autoReplies.signals.timing.title',
                                    )}
                                    hint={t('autoReplies.signals.timing.hint')}
                                    checked={d.timing.enabled}
                                    disabled={readOnly}
                                    onChange={(x) =>
                                        detect({
                                            timing: { ...d.timing, enabled: x },
                                        })
                                    }
                                    testId="auto-replies-signal-timing"
                                >
                                    <div className="flex flex-wrap gap-4">
                                        {seconds(
                                            'min_seconds',
                                            t('autoReplies.signals.from'),
                                        )}
                                        {seconds(
                                            'max_seconds',
                                            t('autoReplies.signals.to'),
                                        )}
                                    </div>
                                </Choice>
                                <Choice
                                    title={t(
                                        'autoReplies.signals.phrase.title',
                                    )}
                                    hint={t('autoReplies.signals.phrase.hint')}
                                    checked={d.phrases.enabled}
                                    disabled={readOnly}
                                    onChange={(x) =>
                                        detect({
                                            phrases: {
                                                ...d.phrases,
                                                enabled: x,
                                            },
                                        })
                                    }
                                    testId="auto-replies-signal-phrase"
                                >
                                    <PhraseEditor
                                        list={d.phrases.list}
                                        ready={server.default_phrases}
                                        readOnly={readOnly}
                                        onChange={(list) =>
                                            detect({
                                                phrases: { ...d.phrases, list },
                                            })
                                        }
                                    />
                                    <FieldError
                                        text={errors['detection.phrases.list']}
                                    />
                                </Choice>
                                {(['repeated', 'not_read'] as const).map(
                                    (k) => (
                                        <Choice
                                            key={k}
                                            title={t(
                                                `autoReplies.signals.${k}.title`,
                                            )}
                                            hint={t(
                                                `autoReplies.signals.${k}.hint`,
                                            )}
                                            checked={d[k]}
                                            disabled={readOnly}
                                            onChange={(x) => detect({ [k]: x })}
                                            testId={`auto-replies-signal-${k}`}
                                        />
                                    ),
                                )}
                            </div>
                            <FieldError text={errors.detection} />
                        </Row>
                        <Row
                            label={t('autoReplies.sensitivity.title')}
                            hint={t('autoReplies.sensitivity.hint')}
                        >
                            <Segmented
                                aria-label={t('autoReplies.sensitivity.title')}
                                value={String(d.min_signals)}
                                disabled={readOnly}
                                onValueChange={(x) =>
                                    detect({ min_signals: Number(x) })
                                }
                                options={[1, 2, 3, 4].map((n) => ({
                                    value: String(n),
                                    label: String(n),
                                    disabled: n > Math.max(1, on),
                                    testId: `auto-replies-min-${n}`,
                                }))}
                            />
                            {d.min_signals === 1 && (
                                <p className="flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-400">
                                    <TriangleAlert
                                        className="mt-0.5 size-4 shrink-0"
                                        aria-hidden
                                    />
                                    {t('autoReplies.sensitivity.one')}
                                </p>
                            )}
                            <FieldError
                                text={errors['detection.min_signals']}
                            />
                        </Row>
                        <Separator />
                        <Row label={t('autoReplies.ai.title')}>
                            {number ? (
                                <p className="text-sm text-muted-foreground">
                                    {t('autoReplies.ai.shared')}
                                </p>
                            ) : (
                                <AISettings
                                    ai={v.ai ?? server.ai}
                                    used={server.ai_used}
                                    available={server.ai_available}
                                    readOnly={readOnly}
                                    error={errors['ai.monthly_limit']}
                                    onChange={(ai) =>
                                        setV((p) => ({ ...p, ai }))
                                    }
                                />
                            )}
                        </Row>
                    </>
                )}
            </Section>

            {!off && <PreviewSection number={number} input={v} />}
            {!number && !readOnly && server.mode !== 'off' && (
                <Recount
                    ready={
                        server.overridden_numbers.length > 0 ||
                        (server.mode === 'apply' && server.effects.campaign)
                    }
                />
            )}
        </div>
    );
}

function AISettings({
    ai,
    used,
    available,
    readOnly,
    error,
    onChange,
}: {
    ai: AutoReplies['ai'];
    used: number;
    available: boolean;
    readOnly: boolean;
    error?: string;
    onChange: (ai: AutoReplies['ai']) => void;
}) {
    const t = useT();
    return (
        <div className="space-y-4">
            <label className="flex items-center justify-between gap-4 text-sm">
                <span>{t('autoReplies.ai.enabled')}</span>
                <Switch
                    checked={ai.enabled}
                    disabled={readOnly}
                    onCheckedChange={(x) =>
                        onChange({
                            enabled: x,
                            monthly_limit: ai.monthly_limit || 500,
                        })
                    }
                    data-testid="auto-replies-ai"
                />
            </label>
            <p
                className="flex items-start gap-2 rounded-xl border bg-muted/30 px-4 py-3 text-sm text-muted-foreground"
                data-testid="auto-replies-ai-notice"
            >
                <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t('autoReplies.ai.notice')}
            </p>
            {ai.enabled && (
                <div className="space-y-2">
                    <span className="block text-sm">
                        {t('autoReplies.ai.limit')}
                    </span>
                    <NumberField
                        className="w-40"
                        min={1}
                        max={100000}
                        value={ai.monthly_limit}
                        disabled={readOnly}
                        aria-label={t('autoReplies.ai.limit')}
                        aria-invalid={!!error || undefined}
                        onValueChange={(x) =>
                            onChange({ ...ai, monthly_limit: x ?? 1 })
                        }
                    />
                    <FieldError text={error} />
                    <p className="text-xs text-muted-foreground">
                        {t('autoReplies.ai.used', { count: used })}
                    </p>
                </div>
            )}
            {!available && (
                <p className="text-sm text-amber-700 dark:text-amber-400">
                    {t('autoReplies.ai.unavailable')}{' '}
                    <Link
                        href="/settings/ai"
                        className="underline underline-offset-4"
                    >
                        {t('autoReplies.ai.settings')}
                    </Link>
                </p>
            )}
        </div>
    );
}

/** What the settings on the screen would have labelled lately. */
function PreviewSection({
    number,
    input,
}: {
    number: string | null;
    input: AutoReplySettings;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [busy, start] = useTransition();
    const [result, setResult] = useState<{ of: string; p: Preview } | null>(
        null,
    );
    // Only what is recognised matters here, not the effects.
    const now = JSON.stringify(input.detection);
    const run = () =>
        start(async () => {
            const r = await previewAutoRepliesAction(number, input);
            if (notify(r)) setResult({ of: now, p: r.data });
        });
    const p = result?.p;
    return (
        <Section
            title={t('autoReplies.preview.title')}
            description={t('autoReplies.preview.hint')}
        >
            <Button
                variant="outline"
                disabled={busy}
                onClick={run}
                data-testid="auto-replies-preview"
            >
                {busy ? <Spinner /> : <Eye />}
                {t('autoReplies.preview.run')}
            </Button>
            {p && (
                <div
                    className="space-y-3 text-sm"
                    aria-live="polite"
                    data-testid="auto-replies-preview-result"
                >
                    {result.of !== now && (
                        <p className="text-amber-700 dark:text-amber-400">
                            {t('autoReplies.preview.stale')}
                        </p>
                    )}
                    <p className="font-medium">
                        {t('autoReplies.preview.result', {
                            checked: p.checked_count,
                            marked: p.marked_count,
                        })}
                    </p>
                    {p.undecided_count > 0 && (
                        <p className="text-muted-foreground">
                            {t('autoReplies.preview.undecided', {
                                count: p.undecided_count,
                            })}
                        </p>
                    )}
                    {p.truncated && (
                        <p className="text-muted-foreground">
                            {t('autoReplies.preview.truncated')}
                        </p>
                    )}
                    {p.items.length > 0 && p.items.every((m) => !m.text) && (
                        <p className="text-muted-foreground">
                            {t('autoReplies.preview.hidden')}
                        </p>
                    )}
                    {p.items.length > 0 && (
                        <ul className="max-h-96 divide-y overflow-y-auto rounded-xl border">
                            {p.items.map((m) => (
                                <li
                                    key={m.message_id}
                                    className="space-y-1.5 px-4 py-3"
                                >
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-muted-foreground">
                                        <span className="font-medium text-foreground">
                                            {m.contact_name}
                                        </span>
                                        <time dateTime={m.occurred_at}>
                                            {formatDateTime(m.occurred_at)}
                                        </time>
                                    </div>
                                    {m.text && (
                                        <p className="break-words whitespace-pre-wrap">
                                            {m.text}
                                        </p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {autoReplyReasons(
                                            {
                                                automatic: true,
                                                pending: false,
                                                decided_by: 'signals',
                                                signals: m.signals,
                                                phrase: m.phrase,
                                                delay_seconds: m.delay_seconds,
                                            },
                                            t,
                                        ).map((r) => (
                                            <Badge
                                                key={r}
                                                variant="secondary"
                                                className="h-auto max-w-full text-left whitespace-normal"
                                            >
                                                {r}
                                            </Badge>
                                        ))}
                                        {m.conversation_id && (
                                            <Link
                                                href={`/inbox?status=all&c=${m.conversation_id}`}
                                                className="ml-auto text-xs text-primary underline-offset-4 hover:underline"
                                            >
                                                {t('autoReplies.preview.open')}
                                            </Link>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </Section>
    );
}

/** Takes the automatic ones out of the replies of recent campaigns. */
function Recount({ ready }: { ready: boolean }) {
    const t = useT();
    const ask = useConfirm();
    const [busy, start] = useTransition();
    const [r, setR] = useState<Schemas['AutoReplyRecount'] | null>(null);
    const run = async () => {
        if (
            !(await ask({
                title: t('autoReplies.recount.title'),
                description: t('autoReplies.recount.confirm'),
                confirmLabel: t('autoReplies.recount.run'),
            }))
        )
            return;
        start(async () => {
            const res = await recountAutoRepliesAction();
            if (notify(res)) setR(res.data);
        });
    };
    return (
        <Section
            title={t('autoReplies.recount.title')}
            description={t('autoReplies.recount.hint')}
        >
            <Button
                variant="outline"
                disabled={busy || !ready}
                onClick={() => void run()}
                data-testid="auto-replies-recount"
            >
                {busy ? <Spinner /> : <RotateCcw />}
                {t('autoReplies.recount.run')}
            </Button>
            {!ready && (
                <p className="text-sm text-muted-foreground">
                    {t('autoReplies.recount.needsEffect')}
                </p>
            )}
            {r && (
                <div className="space-y-2 text-sm" aria-live="polite">
                    <p>
                        {t('autoReplies.recount.done', {
                            checked: r.checked_count,
                            changed: r.changed_count,
                        })}
                    </p>
                    {r.unreliable.length > 0 && (
                        <p className="text-muted-foreground">
                            {t('autoReplies.recount.unreliable', {
                                names: r.unreliable
                                    .map((c) => c.name)
                                    .join(', '),
                            })}
                        </p>
                    )}
                    {r.remaining && <p>{t('autoReplies.recount.more')}</p>}
                </div>
            )}
        </Section>
    );
}
