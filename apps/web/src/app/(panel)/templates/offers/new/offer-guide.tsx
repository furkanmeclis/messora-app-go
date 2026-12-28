'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    AlertCircle,
    CircleCheck,
    Clock,
    Copy,
    Hourglass,
    ImageIcon,
    Megaphone,
    RefreshCw,
    Send,
    Settings2,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { newIdempotencyKey, notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { useDisplayPrefs } from '@/components/display-preferences';
import { MediaLibraryPicker } from '@/components/media-library/picker';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Combobox } from '@/components/ui/combobox';
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import { libraryPreviewSrc } from '@/lib/media-url';
import { templateLanguageOptions } from '@/lib/template-languages';
import { templateTitle } from '@/lib/templates';
import { utcToZoned, zonedToUtc } from '@/lib/timezone';
import type { Offer, Schemas, Template } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DepartmentChoices } from '../../department-choices';
import { templateName } from '../../new/draft';
import { createGuidedOfferAction, offerTemplateAction } from '../actions';
import {
    ApprovalBadge,
    countdown,
    OfferStatusBadge,
    usePollWhile,
} from '../offers-client';
import {
    GUIDE_LIMITS,
    approvalOf,
    bodyVariables,
    emptyGuide,
    endPresets,
    fieldOfServer,
    guideBody,
    guideProblems,
    hasAdvancedError,
    defaultAccount,
    previewComponents,
    recentCoupons,
    reusableTemplates,
    suggestedName,
    webAddress,
    type GuideForm,
} from './guide';

type Option = { id: string; name: string };

function Counter({ value, max }: { value: string; max: number }) {
    const n = [...value].length;
    return (
        <span
            className={cn(
                'text-xs text-muted-foreground tabular-nums',
                n > max && 'font-medium text-destructive',
            )}
        >
            {n}/{max}
        </span>
    );
}

function Step({
    n,
    title,
    hint,
    children,
}: {
    n: number;
    title: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <section
            className="space-y-4 border-b pb-6 last:border-b-0"
            aria-labelledby={`offer-step-${n}`}
        >
            <div className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {n}
                </span>
                <div>
                    <h2 id={`offer-step-${n}`} className="font-medium">
                        {title}
                    </h2>
                    {hint && (
                        <p className="text-sm text-muted-foreground">{hint}</p>
                    )}
                </div>
            </div>
            <div className="space-y-4 sm:pl-9">{children}</div>
        </section>
    );
}

function Field({
    id,
    label,
    error,
    hint,
    counter,
    children,
}: {
    id: string;
    label: string;
    error?: string;
    hint?: React.ReactNode;
    counter?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5" data-invalid={error ? true : undefined}>
            <div className="flex items-center justify-between gap-2">
                <label htmlFor={id} className="text-sm font-medium">
                    {label}
                </label>
                {counter}
            </div>
            {children}
            {error ? (
                <p
                    id={`${id}-error`}
                    role="alert"
                    className="text-sm text-destructive"
                >
                    {error}
                </p>
            ) : (
                hint && <p className="text-xs text-muted-foreground">{hint}</p>
            )}
        </div>
    );
}

/**
 * The offer screen: title and end, coupon and link, the message, then
 * submit. Messora creates the limited-time offer template from the same
 * fields (or reuses an approved one), so nothing is typed twice; the live
 * preview shows what WhatsApp shows.
 */
export function OfferGuide({
    offers,
    templates,
    accounts,
    departments,
    language,
    canStart,
}: {
    offers: Offer[];
    templates: Template[];
    accounts: Option[];
    /** What the new template can be opened to; empty outside the mode. */
    departments: Schemas['DepartmentRef'][];
    language: string;
    canStart: boolean;
}) {
    const t = useT();
    const { timeZone } = useDisplayPrefs();
    const { guard } = useReauth();
    const router = useRouter();
    const reusable = useMemo(() => reusableTemplates(templates), [templates]);
    const coupons = useMemo(() => recentCoupons(offers), [offers]);
    const [now] = useState(() => new Date());
    const [f, setF] = useState<GuideForm>(() =>
        emptyGuide(now, {
            language,
            account_id: defaultAccount(accounts, templates),
            body: t('offers.guide.defaultBody'),
            button_text: t('offers.guide.defaultButton'),
        }),
    );
    const locale = useLocale();
    const languages = useMemo(
        () => templateLanguageOptions(locale, f.language),
        [locale, f.language],
    );
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [failure, setFailure] = useState<string | null>(null);
    const [confirm, setConfirm] = useState(false);
    const [advanced, setAdvanced] = useState(false);
    const [imageName, setImageName] = useState('');
    const [idem, setIdem] = useState(newIdempotencyKey);
    const [pending, startTransition] = useTransition();
    const [done, setDone] = useState<{
        offer: Offer;
        template: Template | null;
    } | null>(null);
    const [tick, setTick] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setTick(Date.now()), 30_000);
        return () => clearInterval(id);
    }, []);

    /** A corrected field's error goes, and the summary above. */
    const corrected = (field: string) => {
        setFailure(null);
        setErrors((p) =>
            Object.fromEntries(Object.entries(p).filter(([k]) => k !== field)),
        );
    };
    const set = <K extends keyof GuideForm>(k: K, v: GuideForm[K]) => {
        setF((p) => ({ ...p, [k]: v }));
        corrected(k);
    };
    const err = (k: string) => errors[k];
    const aria = (k: string) => ({
        id: `offer-${k}`,
        'aria-invalid': errors[k] ? true : undefined,
        'aria-describedby': errors[k] ? `offer-${k}-error` : undefined,
    });
    const reused = reusable.find((x) => x.id === f.template_id);
    // A department deleted meanwhile is no longer offered nor sent.
    const departmentIds = f.department_ids.filter((id) =>
        departments.some((d) => d.id === id),
    );
    const vars = bodyVariables(f.body);
    const ends = Date.parse(f.ends_at);

    const setMode = (mode: GuideForm['mode']) =>
        setF((p) => ({
            ...p,
            mode,
            // The newest approved template is picked for you.
            template_id:
                mode === 'reuse' ? p.template_id || reusable[0]?.id || '' : '',
        }));

    // After the render that opens "Advanced options" for an error there.
    const focusField = (k: string) =>
        requestAnimationFrame(() =>
            document.getElementById(`offer-${k}`)?.focus(),
        );

    const validate = (): boolean => {
        const found = guideProblems(f, new Date(), accounts.length);
        const msgs = Object.fromEntries(
            Object.entries(found).map(([k, p]) => [
                k,
                t(`offers.guide.problems.${p}`),
            ]),
        );
        setErrors(msgs);
        if (hasAdvancedError(msgs)) setAdvanced(true);
        if (Object.keys(msgs).length > 0) {
            focusField(Object.keys(msgs)[0]!);
            toast.error(t('offers.guide.fix'));
            return false;
        }
        return true;
    };

    const send = () => {
        setConfirm(false);
        setFailure(null);
        startTransition(async () => {
            const r = await guard(() =>
                createGuidedOfferAction(
                    guideBody({ ...f, department_ids: departmentIds }),
                    idem,
                ),
            );
            setIdem(newIdempotencyKey());
            if (r.ok) {
                notify(r);
                setDone(r.data);
                window.scrollTo({ top: 0 });
                return;
            }
            const fields = Object.fromEntries(
                Object.entries(r.fieldErrors ?? {}).map(([k, v]) => [
                    fieldOfServer(k),
                    v,
                ]),
            );
            setErrors(fields);
            if (hasAdvancedError(fields)) setAdvanced(true);
            // The list on the page was out of date: read it again.
            if (fields.department_ids) router.refresh();
            setFailure(r.message);
            const first = Object.keys(fields)[0];
            if (first) focusField(first);
        });
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!validate()) return;
        if (f.mode === 'new') setConfirm(true);
        else send();
    };

    if (done)
        return (
            <OfferCreated
                offer={done.offer}
                template={done.template}
                canStart={canStart}
                onAnother={() => {
                    setDone(null);
                    setF((p) => ({
                        ...emptyGuide(new Date(), {
                            language: p.language,
                            account_id: p.account_id,
                            body: t('offers.guide.defaultBody'),
                            button_text: t('offers.guide.defaultButton'),
                        }),
                    }));
                }}
            />
        );

    const preview =
        f.mode === 'reuse' && reused ? (
            <WhatsAppPreview
                components={reused.components}
                expiresAt={Number.isFinite(ends) ? ends : undefined}
                coupon={f.coupon_code || undefined}
                mediaSrc={
                    f.image_asset_id
                        ? libraryPreviewSrc(f.image_asset_id)
                        : undefined
                }
            />
        ) : (
            <WhatsAppPreview
                components={previewComponents(f)}
                literal={{
                    body: Object.fromEntries(
                        vars.map((v, i) => [v, f.body_examples[i] ?? '']),
                    ),
                }}
                mediaSrc={
                    f.image_asset_id
                        ? libraryPreviewSrc(f.image_asset_id)
                        : undefined
                }
                expiresAt={Number.isFinite(ends) ? ends : undefined}
                coupon={f.coupon_code || undefined}
            />
        );

    let n = 0;
    return (
        <form
            onSubmit={submit}
            noValidate
            className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]"
            data-testid="offer-guide"
        >
            <div className="min-w-0 space-y-6">
                {failure && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertTitle>{failure}</AlertTitle>
                    </Alert>
                )}

                <Step
                    n={++n}
                    title={t('offers.guide.offer')}
                    hint={t('offers.guide.offerHint')}
                >
                    <Field
                        id="offer-title"
                        label={t('offers.guide.headline')}
                        error={err('title')}
                        hint={t('offers.guide.headlineHint')}
                        counter={
                            f.mode === 'new' && (
                                <Counter
                                    value={f.title}
                                    max={GUIDE_LIMITS.title}
                                />
                            )
                        }
                    >
                        <Input
                            {...aria('title')}
                            value={f.title}
                            autoFocus
                            maxLength={120}
                            onChange={(e) => set('title', e.target.value)}
                        />
                    </Field>
                    <Field
                        id="offer-ends_at"
                        label={t('offers.guide.ends')}
                        error={err('ends_at')}
                        hint={
                            <span className="flex items-center gap-1">
                                <Clock className="size-3" />
                                {Number.isFinite(ends)
                                    ? `${countdown(t, ends, tick)} · `
                                    : ''}
                                {t('offers.guide.endsHint')}
                            </span>
                        }
                    >
                        <DateTimePicker
                            id="offer-ends_at"
                            min={utcToZoned(f.starts_at, timeZone)}
                            value={utcToZoned(f.ends_at, timeZone)}
                            onValueChange={(v) => {
                                const at = zonedToUtc(v, timeZone);
                                if (at) set('ends_at', at.toISOString());
                            }}
                        />
                        <div
                            className="flex flex-wrap gap-2"
                            data-testid="offer-end-presets"
                        >
                            {endPresets(now).map((p) => (
                                <Button
                                    key={p.key}
                                    type="button"
                                    size="sm"
                                    variant={
                                        Math.abs(p.at.getTime() - ends) < 60_000
                                            ? 'secondary'
                                            : 'outline'
                                    }
                                    onClick={() =>
                                        set('ends_at', p.at.toISOString())
                                    }
                                >
                                    {t(`offers.guide.presets.${p.key}`)}
                                </Button>
                            ))}
                        </div>
                    </Field>
                </Step>

                <Step
                    n={++n}
                    title={t('offers.guide.buttons')}
                    hint={t('offers.guide.buttonsHint')}
                >
                    <Field
                        id="offer-coupon_code"
                        label={t('offers.guide.coupon')}
                        error={err('coupon_code')}
                        hint={t('offers.guide.couponHint')}
                        counter={
                            <Counter
                                value={f.coupon_code}
                                max={GUIDE_LIMITS.coupon}
                            />
                        }
                    >
                        <Input
                            {...aria('coupon_code')}
                            className="font-mono uppercase"
                            value={f.coupon_code}
                            maxLength={20}
                            onChange={(e) =>
                                set('coupon_code', e.target.value.toUpperCase())
                            }
                        />
                        {coupons.length > 0 && (
                            <div
                                className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
                                data-testid="offer-recent-coupons"
                            >
                                {t('offers.guide.recent')}:
                                {coupons.map((c) => (
                                    <Button
                                        key={c}
                                        type="button"
                                        size="xs"
                                        variant="outline"
                                        className="font-mono"
                                        aria-label={t('offers.guide.useCode', {
                                            code: c,
                                        })}
                                        onClick={() => set('coupon_code', c)}
                                    >
                                        <Copy /> {c}
                                    </Button>
                                ))}
                            </div>
                        )}
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
                        <Field
                            id="offer-cta_url"
                            label={t('offers.guide.url')}
                            error={err('cta_url')}
                        >
                            <Input
                                {...aria('cta_url')}
                                inputMode="url"
                                placeholder="https://"
                                value={f.cta_url}
                                onChange={(e) => set('cta_url', e.target.value)}
                                onBlur={() => {
                                    const v = webAddress(f.cta_url);
                                    if (v !== f.cta_url) set('cta_url', v);
                                }}
                            />
                        </Field>
                        {f.mode === 'new' && (
                            <Field
                                id="offer-button_text"
                                label={t('offers.guide.buttonText')}
                                error={err('button_text')}
                                counter={
                                    <Counter
                                        value={f.button_text}
                                        max={GUIDE_LIMITS.button}
                                    />
                                }
                            >
                                <Input
                                    {...aria('button_text')}
                                    value={f.button_text}
                                    onChange={(e) =>
                                        set('button_text', e.target.value)
                                    }
                                />
                            </Field>
                        )}
                    </div>
                </Step>

                <Step
                    n={++n}
                    title={t('offers.guide.message')}
                    hint={t('offers.guide.messageHint')}
                >
                    {reusable.length > 0 && (
                        <RadioCards
                            value={f.mode}
                            onValueChange={(v) =>
                                setMode(v as GuideForm['mode'])
                            }
                            className="grid-cols-1 sm:grid-cols-2"
                            aria-label={t('offers.guide.message')}
                        >
                            <RadioCard value="new">
                                <span className="flex items-center gap-2 font-medium">
                                    <Send className="size-4 text-muted-foreground" />
                                    {t('offers.guide.modes.new')}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    {t('offers.guide.modes.newHint')}
                                </span>
                            </RadioCard>
                            <RadioCard value="reuse">
                                <span className="flex items-center gap-2 font-medium">
                                    <CircleCheck className="size-4 text-muted-foreground" />
                                    {t('offers.guide.modes.reuse')}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    {t('offers.guide.modes.reuseHint')}
                                </span>
                            </RadioCard>
                        </RadioCards>
                    )}
                    {f.mode === 'reuse' ? (
                        <Field
                            id="offer-template_id"
                            label={t('offers.guide.template')}
                            error={err('template_id')}
                        >
                            <Select
                                value={f.template_id}
                                onValueChange={(v) => set('template_id', v)}
                            >
                                <SelectTrigger
                                    {...aria('template_id')}
                                    className="w-full"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {reusable.map((x) => (
                                        <SelectItem key={x.id} value={x.id}>
                                            {templateTitle(x, offers)} (
                                            {x.language})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                    ) : (
                        <>
                            <Field
                                id="offer-image"
                                label={t('offers.guide.image')}
                                error={err('image')}
                                hint={t('offers.guide.imageHint')}
                            >
                                {f.image_asset_id ? (
                                    <div className="flex items-center gap-2">
                                        {/* eslint-disable-next-line @next/next/no-img-element -- a streamed private file */}
                                        <img
                                            src={`/bff/library/${f.image_asset_id}?thumbnail=1`}
                                            alt=""
                                            className="size-12 rounded-md border object-cover"
                                        />
                                        <span className="min-w-0 flex-1 truncate text-sm">
                                            {imageName || f.image_asset_id}
                                        </span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={() =>
                                                setF((p) => ({
                                                    ...p,
                                                    image_asset_id: '',
                                                    header:
                                                        p.header === 'image'
                                                            ? 'none'
                                                            : p.header,
                                                }))
                                            }
                                        >
                                            <X />{' '}
                                            {t('offers.guide.removeImage')}
                                        </Button>
                                    </div>
                                ) : (
                                    <div id="offer-image" tabIndex={-1}>
                                        <MediaLibraryPicker
                                            kinds={['image']}
                                            accept="image/jpeg,image/png"
                                            testId="offer-guide-image"
                                            onAsset={(a) => {
                                                setImageName(a.name);
                                                corrected('image');
                                                setF((p) => ({
                                                    ...p,
                                                    image_asset_id: a.id,
                                                    header: 'image',
                                                }));
                                            }}
                                        />
                                    </div>
                                )}
                            </Field>
                            <Field
                                id="offer-body"
                                label={t('offers.guide.body')}
                                error={err('body')}
                                hint={t('offers.guide.bodyHint')}
                                counter={
                                    <Counter
                                        value={f.body}
                                        max={GUIDE_LIMITS.body}
                                    />
                                }
                            >
                                <Textarea
                                    {...aria('body')}
                                    rows={4}
                                    value={f.body}
                                    onChange={(e) =>
                                        set('body', e.target.value)
                                    }
                                />
                            </Field>
                            {vars.map((v, i) => (
                                <Field
                                    key={v}
                                    id={`offer-example-${i}`}
                                    label={t('offers.guide.example', { n: v })}
                                    error={err(`example-${i}`)}
                                >
                                    <Input
                                        {...aria(`example-${i}`)}
                                        value={f.body_examples[i] ?? ''}
                                        onChange={(e) => {
                                            const ex = [...f.body_examples];
                                            ex[i] = e.target.value;
                                            set('body_examples', ex);
                                            corrected(`example-${i}`);
                                        }}
                                    />
                                </Field>
                            ))}
                        </>
                    )}
                </Step>

                {f.mode === 'new' && departments.length > 0 && (
                    <Step
                        n={++n}
                        title={t('approvals.templateDepartments')}
                        hint={t('templates.builder.departmentsHint')}
                    >
                        <div
                            id="offer-department_ids"
                            tabIndex={-1}
                            className="space-y-2"
                            data-testid="offer-departments"
                        >
                            <DepartmentChoices
                                departments={departments}
                                value={departmentIds}
                                onChange={(ids) => set('department_ids', ids)}
                            />
                            {err('department_ids') && (
                                <p
                                    role="alert"
                                    className="text-sm text-destructive"
                                >
                                    {err('department_ids')}
                                </p>
                            )}
                        </div>
                    </Step>
                )}

                <details
                    className="group rounded-lg border px-4 py-3"
                    data-testid="offer-advanced"
                    open={advanced}
                    onToggle={(e) => setAdvanced(e.currentTarget.open)}
                >
                    <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                        <Settings2 className="size-4 text-muted-foreground" />
                        {t('offers.guide.advanced')}
                        <span className="font-normal text-muted-foreground">
                            · {t('offers.guide.advancedHint')}
                        </span>
                    </summary>
                    <div className="mt-4 space-y-4">
                        {f.mode === 'new' && (
                            <div className="grid gap-4 sm:grid-cols-2">
                                {accounts.length > 1 && (
                                    <Field
                                        id="offer-account_id"
                                        label={t('offers.guide.account')}
                                        error={err('account_id')}
                                    >
                                        <Select
                                            value={f.account_id}
                                            onValueChange={(v) =>
                                                set('account_id', v)
                                            }
                                        >
                                            <SelectTrigger
                                                {...aria('account_id')}
                                                className="w-full"
                                            >
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {accounts.map((a) => (
                                                    <SelectItem
                                                        key={a.id}
                                                        value={a.id}
                                                    >
                                                        {a.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                )}
                                <Field
                                    id="offer-name"
                                    label={t('offers.guide.name')}
                                    error={err('name')}
                                >
                                    <Input
                                        {...aria('name')}
                                        className="font-mono"
                                        value={f.name}
                                        placeholder={t(
                                            'offers.guide.namePlaceholder',
                                            {
                                                name: suggestedName(
                                                    f.title,
                                                    now,
                                                ),
                                            },
                                        )}
                                        onChange={(e) =>
                                            set(
                                                'name',
                                                templateName(
                                                    e.target.value,
                                                ).replace(/[^a-z0-9_]/g, '_'),
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    id="offer-language"
                                    label={t('offers.guide.language')}
                                    error={err('language')}
                                >
                                    <Combobox
                                        id="offer-language"
                                        options={languages}
                                        value={f.language}
                                        onValueChange={(v) =>
                                            set('language', v)
                                        }
                                    />
                                </Field>
                            </div>
                        )}
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                id="offer-starts_at"
                                label={t('offers.guide.starts')}
                                error={err('starts_at')}
                            >
                                <DateTimePicker
                                    id="offer-starts_at"
                                    value={utcToZoned(f.starts_at, timeZone)}
                                    onValueChange={(v) => {
                                        const at = zonedToUtc(v, timeZone);
                                        if (at)
                                            set('starts_at', at.toISOString());
                                    }}
                                />
                            </Field>
                            <Field
                                id="offer-discount_text"
                                label={t('offers.fields.discount')}
                                error={err('discount_text')}
                            >
                                <Input
                                    {...aria('discount_text')}
                                    maxLength={60}
                                    placeholder={t(
                                        'offers.fields.discountPlaceholder',
                                    )}
                                    value={f.discount_text}
                                    onChange={(e) =>
                                        set('discount_text', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                id="offer-product"
                                label={t('offers.fields.product')}
                            >
                                <Input
                                    id="offer-product"
                                    maxLength={200}
                                    value={f.product}
                                    onChange={(e) =>
                                        set('product', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                id="offer-description"
                                label={t('offers.fields.description')}
                            >
                                <Input
                                    id="offer-description"
                                    maxLength={2000}
                                    value={f.description}
                                    onChange={(e) =>
                                        set('description', e.target.value)
                                    }
                                />
                            </Field>
                        </div>
                        {f.mode === 'new' && (
                            <>
                                <label className="flex items-center gap-2 text-sm">
                                    <Checkbox
                                        checked={f.header === 'text'}
                                        onCheckedChange={(v) =>
                                            set(
                                                'header',
                                                v === true
                                                    ? 'text'
                                                    : f.image_asset_id
                                                      ? 'image'
                                                      : 'none',
                                            )
                                        }
                                    />
                                    {t('offers.guide.textHeader')}
                                </label>
                                {f.header === 'text' && (
                                    <Field
                                        id="offer-header_text"
                                        label={t('offers.guide.headerText')}
                                        error={err('header_text')}
                                        counter={
                                            <Counter
                                                value={f.header_text}
                                                max={GUIDE_LIMITS.header}
                                            />
                                        }
                                    >
                                        <Input
                                            {...aria('header_text')}
                                            value={f.header_text}
                                            onChange={(e) =>
                                                set(
                                                    'header_text',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </Field>
                                )}
                            </>
                        )}
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={!f.publish}
                                onCheckedChange={(v) =>
                                    set('publish', v !== true)
                                }
                            />
                            {t('offers.guide.draft')}
                        </label>
                        <p className="text-sm">
                            <Link
                                href="/templates/new"
                                className="text-primary underline-offset-4 hover:underline"
                            >
                                {t('offers.guide.builder')}
                            </Link>
                        </p>
                    </div>
                </details>

                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        type="submit"
                        disabled={pending}
                        data-testid="offer-guide-submit"
                    >
                        {pending ? <Spinner /> : <Send />}
                        {f.mode === 'new'
                            ? t('templates.create.submit')
                            : t('offers.guide.create')}
                    </Button>
                    <Link
                        href="/templates/offers"
                        className={buttonVariants({ variant: 'ghost' })}
                    >
                        {t('common.cancel')}
                    </Link>
                </div>
            </div>

            <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
                <div>
                    <p className="text-sm font-medium">
                        {t('offers.guide.preview')}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {t('offers.guide.previewHint')}
                    </p>
                </div>
                <div data-testid="offer-guide-preview">{preview}</div>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <ImageIcon className="size-3" />
                    {t('offers.guide.category')}
                </p>
            </aside>

            <AlertDialog open={confirm} onOpenChange={setConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {t('offers.guide.confirmTitle')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {t('offers.guide.confirmBody')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>
                            {t('common.cancel')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={send}
                            data-testid="offer-guide-confirm"
                        >
                            {t('offers.guide.confirm')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </form>
    );
}

/** After saving: the offer, its template's review and the next step. */
function OfferCreated({
    offer,
    template: initial,
    canStart,
    onAnother,
}: {
    offer: Offer;
    template: Template | null;
    canStart: boolean;
    onAnother: () => void;
}) {
    const t = useT();
    const [template, setTemplate] = useState(initial);
    const [checking, startCheck] = useTransition();
    const approval = approvalOf(template ?? undefined);
    const ready = approval === 'approved';
    usePollWhile(approval === 'pending', () => {
        if (!template) return;
        void offerTemplateAction(template.id).then(
            (r) => r.ok && setTemplate(r.data),
        );
    });
    return (
        <div
            className="mx-auto max-w-2xl space-y-6 rounded-xl border p-6"
            data-testid="offer-created"
        >
            <div className="flex flex-wrap items-center gap-3">
                <CircleCheck className="size-6 text-emerald-600" />
                <h2 className="text-lg font-semibold">
                    {t('offers.guide.done.title')}
                </h2>
                <OfferStatusBadge status={offer.status} />
                {template && <ApprovalBadge template={template} />}
            </div>
            <p className="font-medium">{offer.title}</p>
            {template && (
                <Alert
                    variant={
                        approval === 'rejected' ? 'destructive' : 'default'
                    }
                >
                    {approval === 'pending' ? <Hourglass /> : <AlertCircle />}
                    <AlertDescription>
                        {approval === 'rejected'
                            ? template.rejected_reason
                                ? t('offers.guide.done.rejected', {
                                      reason: template.rejected_reason,
                                  })
                                : t('offers.guide.done.rejectedNoReason')
                            : ready
                              ? t('offers.guide.done.approved')
                              : t('offers.guide.done.pending')}
                    </AlertDescription>
                </Alert>
            )}
            <div className="flex flex-wrap items-center gap-3">
                {canStart &&
                    (ready ? (
                        <Link
                            href={`/campaigns/new?offer=${offer.id}`}
                            className={buttonVariants()}
                            data-testid="offer-start-campaign"
                        >
                            <Megaphone /> {t('offers.startCampaign')}
                        </Link>
                    ) : (
                        <Button
                            disabled
                            title={t('offers.guide.done.startDisabled')}
                        >
                            <Megaphone /> {t('offers.startCampaign')}
                        </Button>
                    ))}
                {template && !ready && (
                    <Button
                        variant="outline"
                        disabled={checking}
                        onClick={() =>
                            startCheck(async () => {
                                const r = await offerTemplateAction(
                                    template.id,
                                );
                                if (r.ok) setTemplate(r.data);
                                else notify(r);
                            })
                        }
                    >
                        {checking ? <Spinner /> : <RefreshCw />}
                        {t('offers.guide.done.check')}
                    </Button>
                )}
                <Button variant="ghost" onClick={onAnother}>
                    {t('offers.guide.done.another')}
                </Button>
                <Link
                    href="/templates/offers"
                    className={buttonVariants({ variant: 'ghost' })}
                >
                    {t('offers.guide.done.list')}
                </Link>
            </div>
        </div>
    );
}
