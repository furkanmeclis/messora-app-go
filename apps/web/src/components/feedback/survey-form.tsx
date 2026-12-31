'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import {
    AttachmentPicker,
    type Limits,
    type Pending,
} from '@/components/support/attachments';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import {
    asked,
    emptyPart,
    missingScores,
    publishText,
    toRequest,
    type Display,
    type Form,
    type PartDraft,
} from '@/lib/feedback';
import { moduleName, questionText } from '@/lib/feedback-modules';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { allowListingAction, sendAnswersAction } from './actions';

export type Draft = { parts: PartDraft[]; files: Pending[] };
export const emptyDraft = (): Draft => ({ parts: [], files: [] });

const SCORES = Array.from({ length: 10 }, (_, i) => i + 1);

/** 1–10 as one choice; the arrow keys move it. */
function Score({
    labelledBy,
    value,
    invalid,
    onChange,
    testId,
}: {
    labelledBy: string;
    value: number | undefined;
    invalid: boolean;
    onChange: (v: number) => void;
    testId: string;
}) {
    const t = useT();
    const group = useRef<HTMLDivElement>(null);
    const move = (e: React.KeyboardEvent) => {
        const step = {
            ArrowRight: 1,
            ArrowUp: 1,
            ArrowLeft: -1,
            ArrowDown: -1,
        }[e.key];
        if (!step) return;
        e.preventDefault();
        const next = Math.min(10, Math.max(1, (value ?? 0) + step));
        onChange(next);
        group.current
            ?.querySelector<HTMLElement>(`[data-score="${next}"]`)
            ?.focus();
    };
    return (
        <div className="grid gap-1.5">
            <div
                ref={group}
                role="radiogroup"
                aria-labelledby={labelledBy}
                aria-invalid={invalid || undefined}
                onKeyDown={move}
                className="grid grid-cols-10 gap-1"
                data-testid={testId}
            >
                {SCORES.map((n) => (
                    <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={value === n}
                        data-score={n}
                        tabIndex={(value ?? 1) === n ? 0 : -1}
                        onClick={() => onChange(n)}
                        className={cn(
                            'h-10 rounded-lg border text-sm font-medium tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                            value === n
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'bg-background hover:bg-muted',
                            invalid && 'border-destructive',
                        )}
                    >
                        {n}
                    </button>
                ))}
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
                <span>1 · {t('feedback.panel.lowest')}</span>
                <span>10 · {t('feedback.panel.highest')}</span>
            </div>
            {invalid && (
                <p role="alert" className="text-xs text-destructive">
                    {t('feedback.panel.scoreNeeded')}
                </p>
            )}
        </div>
    );
}

/** The optional permission to publish one answer, with what would show. */
function Publish({
    question,
    text,
    value,
    onChange,
}: {
    question: Schemas['FeedbackPublishQuestion'];
    text: string;
    value: Display | undefined;
    onChange: (v: Display | undefined) => void;
}) {
    const t = useT();
    const id = useId();
    const shown = question.displays.find((d) => d.key === value);
    return (
        <div
            className="grid gap-3 rounded-xl border bg-muted/40 p-3"
            data-testid="feedback-publish"
        >
            <div className="flex items-start gap-2">
                <Checkbox
                    id={id}
                    checked={!!shown}
                    onCheckedChange={(on) =>
                        onChange(
                            on === true
                                ? question.displays.at(-1)!.key
                                : undefined,
                        )
                    }
                    className="mt-0.5"
                />
                <Label htmlFor={id} className="leading-snug">
                    {question.text}
                </Label>
            </div>
            {shown && (
                <>
                    {question.displays.length > 1 && (
                        <div className="grid gap-1.5">
                            <span className="text-xs text-muted-foreground">
                                {t('feedback.publish.signedAs')}
                            </span>
                            <Segmented
                                className="justify-self-start"
                                aria-label={t('feedback.publish.signedAs')}
                                value={shown.key}
                                onValueChange={onChange}
                                options={question.displays.map((d) => ({
                                    value: d.key,
                                    label: t(
                                        `feedback.publish.display.${d.key}`,
                                    ),
                                    testId: `feedback-as-${d.key}`,
                                }))}
                            />
                        </div>
                    )}
                    <figure className="grid gap-1.5">
                        <figcaption className="text-xs text-muted-foreground">
                            {t('feedback.publish.preview')}
                        </figcaption>
                        <blockquote
                            className="rounded-lg border bg-background p-3 text-sm break-words whitespace-pre-line"
                            data-testid="feedback-publish-preview"
                        >
                            {text}
                            <footer className="mt-2 text-xs text-muted-foreground">
                                —{' '}
                                {shown.shown_as ||
                                    t('feedback.publish.anonymousAs')}
                            </footer>
                        </blockquote>
                    </figure>
                </>
            )}
            <p className="text-xs text-muted-foreground">
                {t('feedback.publish.hint')}
            </p>
        </div>
    );
}

/** The questions of a form: a module, two modules, or Messora as a whole. */
export function SurveyForm({
    form,
    invited,
    limits,
    draft,
    onDraft,
    onSent,
}: {
    form: Form;
    invited: boolean;
    limits: Limits;
    draft: Draft;
    onDraft: (d: Draft) => void;
    onSent: (s: Schemas['FeedbackState']) => void;
}) {
    const t = useT();
    const id = useId();
    const [missing, setMissing] = useState<number[]>([]);
    const [pending, start] = useTransition();
    const paste = useRef<((files: File[]) => void) | null>(null);
    const change = (i: number, patch: Partial<PartDraft>) => {
        const parts = form.parts.map((_, j) => draft.parts[j] ?? emptyPart());
        parts[i] = { ...parts[i]!, ...patch };
        onDraft({ ...draft, parts });
    };
    const submit = () => {
        const without = missingScores(form, draft.parts);
        setMissing(without);
        if (without.length > 0) return;
        start(async () => {
            const r = await sendAnswersAction(
                toRequest(
                    form,
                    draft.parts,
                    invited,
                    draft.files.map((f) => f.id),
                ),
            );
            if (notify(r)) onSent(r.data);
        });
    };
    return (
        <form
            className="grid gap-6"
            onSubmit={(e) => {
                e.preventDefault();
                submit();
            }}
            onPaste={(e) => {
                const images = [...e.clipboardData.files].filter((f) =>
                    f.type.startsWith('image/'),
                );
                if (images.length === 0) return;
                e.preventDefault();
                paste.current?.(images);
            }}
            data-testid="feedback-form"
        >
            {form.parts.map((p, i) => {
                const d = draft.parts[i] ?? emptyPart();
                const text = publishText(form, d);
                return (
                    <section key={p.module ?? 'all'} className="grid gap-4">
                        {form.parts.length > 1 && p.module && (
                            <h3 className="border-b pb-1.5 text-sm font-semibold">
                                {moduleName(t, p.module)}
                            </h3>
                        )}
                        {p.questions
                            .filter((q) => asked(q, d.score))
                            .map((q) => {
                                const field = `${id}-${i}-${q.key}`;
                                return (
                                    <div key={q.key} className="grid gap-2">
                                        <Label
                                            id={`${field}-label`}
                                            htmlFor={
                                                q.type === 'text'
                                                    ? field
                                                    : undefined
                                            }
                                            className="block leading-snug"
                                        >
                                            {questionText(t, q.text, p.module)}{' '}
                                            {q.type === 'text' && (
                                                <span className="font-normal text-muted-foreground">
                                                    (
                                                    {t(
                                                        'feedback.panel.optional',
                                                    )}
                                                    )
                                                </span>
                                            )}
                                        </Label>
                                        {q.type === 'score' ? (
                                            <Score
                                                labelledBy={`${field}-label`}
                                                value={d.score}
                                                invalid={
                                                    missing.includes(i) &&
                                                    !d.score
                                                }
                                                onChange={(score) =>
                                                    change(i, { score })
                                                }
                                                testId={`feedback-score-${i}`}
                                            />
                                        ) : (
                                            <Textarea
                                                id={field}
                                                rows={2}
                                                maxLength={2000}
                                                value={d.answers[q.key] ?? ''}
                                                onChange={(e) =>
                                                    change(i, {
                                                        answers: {
                                                            ...d.answers,
                                                            [q.key]:
                                                                e.target.value,
                                                        },
                                                    })
                                                }
                                                data-testid={`feedback-${q.key}-${i}`}
                                            />
                                        )}
                                    </div>
                                );
                            })}
                        {form.publish && !p.unused && text && (
                            <Publish
                                question={form.publish}
                                text={text}
                                value={d.publish}
                                onChange={(publish) => change(i, { publish })}
                            />
                        )}
                    </section>
                );
            })}
            <section className="grid gap-2">
                <h3 className="text-sm font-medium">
                    {t('feedback.panel.screenshots')}{' '}
                    <span className="font-normal text-muted-foreground">
                        ({t('feedback.panel.optional')})
                    </span>
                </h3>
                <AttachmentPicker
                    uploadUrl="/bff/support-upload"
                    limits={limits}
                    value={draft.files}
                    onChange={(files) => onDraft({ ...draft, files })}
                    max={limits.max_files}
                    pasteRef={paste}
                    keepPreviews
                />
                <p className="text-xs text-muted-foreground">
                    {t('feedback.panel.paste')}{' '}
                    <strong className="font-medium text-foreground">
                        {t('feedback.panel.customerData')}
                    </strong>
                </p>
            </section>
            <Button
                type="submit"
                disabled={pending}
                className="justify-self-start"
                data-testid="feedback-send"
            >
                {pending && <Spinner />}
                {t('feedback.panel.send')}
            </Button>
        </form>
    );
}

/** The company's place among the customers on the website. */
export function ListingForm({
    listing,
    text,
    onText,
    onSent,
}: {
    listing: Schemas['FeedbackListingQuestion'];
    text: string;
    onText: (v: string) => void;
    onSent: () => void;
}) {
    const t = useT();
    const id = useId();
    const [consent, setConsent] = useState(false);
    const [logo, setLogo] = useState(false);
    const [pending, start] = useTransition();
    const submit = () =>
        start(async () => {
            const r = await allowListingAction({
                version: listing.version,
                logo,
                text: text.trim() || undefined,
            });
            if (notify(r)) onSent();
        });
    return (
        <form
            className="grid gap-5"
            onSubmit={(e) => {
                e.preventDefault();
                submit();
            }}
            data-testid="feedback-listing"
        >
            <p className="text-sm">
                {t('feedback.listing.intro', { company: listing.company })}
            </p>
            <div className="grid gap-2">
                <Label htmlFor={`${id}-text`} className="block leading-snug">
                    {listing.question}{' '}
                    <span className="font-normal text-muted-foreground">
                        ({t('feedback.panel.optional')})
                    </span>
                </Label>
                <Textarea
                    id={`${id}-text`}
                    rows={3}
                    maxLength={2000}
                    value={text}
                    onChange={(e) => onText(e.target.value)}
                />
            </div>
            <div className="grid gap-3 rounded-xl border bg-muted/40 p-3">
                <div className="flex items-start gap-2">
                    <Checkbox
                        id={`${id}-ok`}
                        checked={consent}
                        onCheckedChange={(v) => setConsent(v === true)}
                        className="mt-0.5"
                    />
                    <Label htmlFor={`${id}-ok`} className="leading-snug">
                        {listing.consent}
                    </Label>
                </div>
                {listing.has_logo && (
                    <div className="flex items-start gap-2">
                        <Checkbox
                            id={`${id}-logo`}
                            checked={logo}
                            onCheckedChange={(v) => setLogo(v === true)}
                            className="mt-0.5"
                        />
                        <Label htmlFor={`${id}-logo`} className="leading-snug">
                            {t('feedback.listing.logo')}
                        </Label>
                    </div>
                )}
                <p className="text-xs text-muted-foreground">
                    {t('feedback.publish.hint')}
                </p>
            </div>
            <Button
                type="submit"
                disabled={pending || !consent}
                className="justify-self-start"
            >
                {pending && <Spinner />}
                {t('feedback.listing.allow')}
            </Button>
        </form>
    );
}
