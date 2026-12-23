'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { campaignDuration, jobsOfShare } from '@/lib/fair-use';
import type { Schemas } from '@/lib/types';
import { updateRuntimeSettingsAction } from '../../admin-actions';
import { useUnsavedGuard } from '../unsaved';

type Runtime = Schemas['PlatformRuntimeSettings'];
type Patch = Schemas['UpdatePlatformRuntimeSettingsRequest'];

/** One section of the runtime settings: a draft, saved as a whole. */
function useSection<K extends keyof Patch & keyof Runtime>(
    key: K,
    initial: Runtime[K],
) {
    const router = useRouter();
    const [draft, setDraft] = useState(initial);
    const [base, setBase] = useState(initial);
    const [pending, start] = useTransition();
    const dirty = JSON.stringify(draft) !== JSON.stringify(base);
    useUnsavedGuard(dirty);
    const save = () =>
        start(async () => {
            const r = await updateRuntimeSettingsAction({
                [key]: draft,
            } as Patch);
            if (notify(r)) {
                const next = r.data[key];
                setBase(next);
                setDraft(next);
                router.refresh();
            }
        });
    return {
        draft,
        setDraft,
        dirty,
        pending,
        save,
        reset: () => setDraft(base),
    };
}

function SectionCard({
    title,
    description,
    children,
    dirty,
    pending,
    onSave,
    onReset,
    testId,
}: {
    title: string;
    description?: string;
    children: React.ReactNode;
    dirty: boolean;
    pending: boolean;
    onSave: () => void;
    onReset: () => void;
    testId: string;
}) {
    const t = useT();
    return (
        <Card data-testid={testId}>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    {title}
                    {dirty && (
                        <Badge
                            variant="outline"
                            className="border-warning/40 text-warning"
                        >
                            {t('admin.settings.unsaved')}
                        </Badge>
                    )}
                </CardTitle>
                {description && (
                    <CardDescription>{description}</CardDescription>
                )}
            </CardHeader>
            <CardContent>
                <form
                    id={`${testId}-form`}
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        onSave();
                    }}
                >
                    {children}
                </form>
            </CardContent>
            <CardFooter className="justify-end gap-2 border-t">
                <Button
                    type="button"
                    variant="ghost"
                    disabled={!dirty || pending}
                    onClick={onReset}
                >
                    <RotateCcw /> {t('admin.settings.reset')}
                </Button>
                <Button
                    type="submit"
                    form={`${testId}-form`}
                    disabled={!dirty || pending}
                    data-testid={`${testId}-save`}
                >
                    {pending ? <Loader2 className="animate-spin" /> : <Save />}
                    {t('common.save')}
                </Button>
            </CardFooter>
        </Card>
    );
}

function Field({
    id,
    label,
    hint,
    example,
    children,
}: {
    id: string;
    label: string;
    hint?: string;
    /** What the value entered means, in numbers. */
    example?: string;
    children: React.ReactNode;
}) {
    return (
        <div className="grid gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            {children}
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            {example && (
                <p
                    className="rounded-lg bg-muted/60 px-3 py-2 text-xs"
                    aria-live="polite"
                    data-testid={`${id}-example`}
                >
                    {example}
                </p>
            )}
        </div>
    );
}

/** Fields of a section that belong together, under a small title. */
function FieldGroup({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <fieldset className="grid gap-3 not-first:border-t not-first:pt-4">
            <legend className="float-left mb-1 w-full text-sm font-medium">
                {title}
            </legend>
            {children}
        </fieldset>
    );
}

/** Text fields of a section, by key, with labels from admin.settings.<section>.<key>. */
function TextFields<T extends Record<string, string>>({
    section,
    value,
    onChange,
    keys,
    type,
}: {
    section: 'branding' | 'legal';
    value: T;
    onChange: (v: T) => void;
    keys: {
        key: keyof T & string;
        type?: string;
        textarea?: boolean;
        required?: boolean;
    }[];
    type?: string;
}) {
    const t = useT();
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            {keys.map((k) => {
                const id = `${section}-${k.key}`;
                const label = t(
                    `admin.settings.${section}.${k.key}` as MessageKey,
                );
                const hint = t(
                    `admin.settings.${section}.${k.key}Hint` as MessageKey,
                );
                return (
                    <div
                        key={k.key}
                        className={k.textarea ? 'sm:col-span-2' : undefined}
                    >
                        <Field
                            id={id}
                            label={label}
                            hint={hint.startsWith('admin.') ? undefined : hint}
                        >
                            {k.textarea ? (
                                <Textarea
                                    id={id}
                                    value={value[k.key]}
                                    maxLength={300}
                                    onChange={(e) =>
                                        onChange({
                                            ...value,
                                            [k.key]: e.target.value,
                                        })
                                    }
                                />
                            ) : (
                                <Input
                                    id={id}
                                    type={k.type ?? type ?? 'text'}
                                    value={value[k.key]}
                                    required={k.required}
                                    onChange={(e) =>
                                        onChange({
                                            ...value,
                                            [k.key]: e.target.value,
                                        })
                                    }
                                />
                            )}
                        </Field>
                    </div>
                );
            })}
        </div>
    );
}

export function TrialForm({ settings }: { settings: Runtime }) {
    const t = useT();
    const s = useSection('signup', settings.signup);
    return (
        <SectionCard
            testId="runtime-signup"
            title={t('admin.settings.signup.title')}
            description={t('admin.settings.signup.description')}
            dirty={s.dirty}
            pending={s.pending}
            onSave={s.save}
            onReset={s.reset}
        >
            <Field
                id="trial-days"
                label={t('admin.settings.signup.trialDays')}
                hint={t('admin.settings.signup.trialDaysHint')}
            >
                <NumberField
                    id="trial-days"
                    className="max-w-40"
                    min={1}
                    max={90}
                    value={s.draft.trial_days}
                    onValueChange={(v) => s.setDraft({ trial_days: v ?? 14 })}
                />
            </Field>
        </SectionCard>
    );
}

export function BrandingForm({ settings }: { settings: Runtime }) {
    const t = useT();
    const s = useSection('branding', settings.branding);
    return (
        <SectionCard
            testId="runtime-branding"
            title={t('admin.settings.nav.branding')}
            description={t('admin.settings.branding.description')}
            dirty={s.dirty}
            pending={s.pending}
            onSave={s.save}
            onReset={s.reset}
        >
            <FieldGroup title={t('admin.settings.branding.identity')}>
                <TextFields
                    section="branding"
                    value={s.draft}
                    onChange={s.setDraft}
                    keys={[
                        { key: 'product_name', required: true },
                        { key: 'company_name', required: true },
                        { key: 'company_address', textarea: true },
                    ]}
                />
            </FieldGroup>
            <FieldGroup title={t('admin.settings.branding.links')}>
                <TextFields
                    section="branding"
                    value={s.draft}
                    onChange={s.setDraft}
                    keys={[
                        { key: 'website_url', type: 'url', required: true },
                        { key: 'support_url', type: 'url', required: true },
                        { key: 'help_url', type: 'url' },
                        { key: 'status_url', type: 'url' },
                        { key: 'support_email', type: 'email' },
                    ]}
                />
            </FieldGroup>
        </SectionCard>
    );
}

export function LegalForm({ settings }: { settings: Runtime }) {
    const t = useT();
    const s = useSection('legal', settings.legal);
    return (
        <SectionCard
            testId="runtime-legal"
            title={t('admin.settings.nav.legal')}
            description={t('admin.settings.legal.description')}
            dirty={s.dirty}
            pending={s.pending}
            onSave={s.save}
            onReset={s.reset}
        >
            <TextFields
                section="legal"
                value={s.draft}
                onChange={s.setDraft}
                type="url"
                keys={[
                    { key: 'privacy_url', required: true },
                    { key: 'terms_url', required: true },
                    { key: 'cookies_url' },
                    { key: 'data_request_url' },
                    { key: 'kvkk_url' },
                ]}
            />
        </SectionCard>
    );
}

export function FairnessForm({ settings }: { settings: Runtime }) {
    const t = useT();
    const s = useSection('fairness', settings.fairness);
    const time = campaignDuration(s.draft.tenant_campaign_mps);
    return (
        <SectionCard
            testId="runtime-fairness"
            title={t('admin.settings.fairness.title')}
            description={t('admin.settings.fairness.description')}
            dirty={s.dirty}
            pending={s.pending}
            onSave={s.save}
            onReset={s.reset}
        >
            <div className="grid items-start gap-6">
                <Field
                    id="tenant-share"
                    label={t('admin.settings.fairness.share')}
                    hint={t('admin.settings.fairness.shareHint')}
                    example={t('admin.settings.fairness.shareExample', {
                        n: jobsOfShare(s.draft.tenant_share),
                    })}
                >
                    <div className="flex items-center gap-2">
                        <NumberField
                            id="tenant-share"
                            min={5}
                            max={100}
                            value={Math.round(s.draft.tenant_share * 100)}
                            onValueChange={(v) =>
                                s.setDraft({
                                    ...s.draft,
                                    tenant_share:
                                        Math.min(100, Math.max(5, v ?? 50)) /
                                        100,
                                })
                            }
                        />
                        <span className="text-sm text-muted-foreground">%</span>
                    </div>
                </Field>
                <Field
                    id="tenant-mps"
                    label={t('admin.settings.fairness.mps')}
                    hint={t('admin.settings.fairness.mpsHint')}
                    example={
                        time
                            ? t('admin.settings.fairness.mpsExample', {
                                  time: t(`common.duration.${time.unit}`, {
                                      n: time.n,
                                  }),
                              })
                            : t('admin.settings.fairness.mpsNone')
                    }
                >
                    <NumberField
                        id="tenant-mps"
                        min={0}
                        max={100000}
                        value={s.draft.tenant_campaign_mps}
                        onValueChange={(v) =>
                            s.setDraft({
                                ...s.draft,
                                tenant_campaign_mps: v ?? 0,
                            })
                        }
                    />
                </Field>
            </div>
        </SectionCard>
    );
}

/** What the two limits do, when they apply and when to change them. */
export function FairnessGuide() {
    const t = useT();
    const parts = ['share', 'mps', 'wait', 'order', 'when'] as const;
    return (
        <Card data-testid="fairness-guide">
            <CardHeader>
                <CardTitle>
                    {t('admin.settings.fairness.guide.title')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                <dl className="grid gap-4">
                    {parts.map((k) => (
                        <div key={k} className="grid gap-0.5">
                            <dt className="font-medium">
                                {t(`admin.settings.fairness.guide.${k}Title`)}
                            </dt>
                            <dd className="text-muted-foreground">
                                {t(`admin.settings.fairness.guide.${k}`)}
                            </dd>
                        </div>
                    ))}
                </dl>
            </CardContent>
        </Card>
    );
}

export function MediaForm({ settings }: { settings: Runtime }) {
    const t = useT();
    const s = useSection('media', settings.media);
    const rows: {
        key: keyof Runtime['media'];
        min: number;
        max: number;
        unit: string;
    }[] = [
        { key: 'import_max_mb', min: 1, max: 50, unit: 'MB' },
        { key: 'logo_max_kb', min: 50, max: 2048, unit: 'KB' },
        { key: 'inbound_max_mb', min: 1, max: 100, unit: 'MB' },
    ];
    return (
        <SectionCard
            testId="runtime-media"
            title={t('admin.settings.media.title')}
            description={t('admin.settings.media.description')}
            dirty={s.dirty}
            pending={s.pending}
            onSave={s.save}
            onReset={s.reset}
        >
            <div className="grid gap-4 sm:grid-cols-3">
                {rows.map((r) => (
                    <Field
                        key={r.key}
                        id={`media-${r.key}`}
                        label={t(`admin.settings.media.${r.key}` as MessageKey)}
                        hint={t('admin.settings.media.range', {
                            min: r.min,
                            max: r.max,
                            unit: r.unit,
                        })}
                    >
                        <div className="flex items-center gap-2">
                            <NumberField
                                id={`media-${r.key}`}
                                min={r.min}
                                max={r.max}
                                value={s.draft[r.key]}
                                onValueChange={(v) =>
                                    s.setDraft({
                                        ...s.draft,
                                        [r.key]: v ?? r.max,
                                    })
                                }
                            />
                            <span className="text-sm text-muted-foreground">
                                {r.unit}
                            </span>
                        </div>
                    </Field>
                ))}
            </div>
        </SectionCard>
    );
}

export function FlagsForm({ settings }: { settings: Runtime }) {
    const t = useT();
    const s = useSection('flags', settings.flags);
    return (
        <SectionCard
            testId="runtime-flags"
            title={t('admin.settings.flags.title')}
            description={t('admin.settings.flags.description')}
            dirty={s.dirty}
            pending={s.pending}
            onSave={s.save}
            onReset={s.reset}
        >
            <ul className="divide-y rounded-xl border">
                {settings.catalogue.flags.map((f) => {
                    const name = t(
                        `admin.settings.flags.items.${f.key}.name` as MessageKey,
                    );
                    const hint = t(
                        `admin.settings.flags.items.${f.key}.hint` as MessageKey,
                    );
                    return (
                        <li key={f.key} className="flex items-start gap-4 p-3">
                            <Switch
                                id={`flag-${f.key}`}
                                data-testid={`flag-${f.key}`}
                                checked={s.draft[f.key] ?? false}
                                onCheckedChange={(v) =>
                                    s.setDraft({ ...s.draft, [f.key]: v })
                                }
                            />
                            <Label
                                htmlFor={`flag-${f.key}`}
                                className="grid gap-0.5 font-normal"
                            >
                                <span className="flex flex-wrap items-center gap-2 font-medium">
                                    {name.startsWith('admin.') ? f.key : name}
                                </span>
                                {!hint.startsWith('admin.') && (
                                    <span className="text-xs text-muted-foreground">
                                        {hint}
                                    </span>
                                )}
                            </Label>
                        </li>
                    );
                })}
            </ul>
        </SectionCard>
    );
}
