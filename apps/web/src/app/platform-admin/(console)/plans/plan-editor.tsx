'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    AlertTriangle,
    Check,
    Infinity as InfinityIcon,
    Loader2,
    RotateCcw,
    Save,
    Sparkles,
} from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { formatBytes, formatPrice } from '@/lib/plan';
import {
    createBody,
    draftOf,
    fromGiB,
    isDirty,
    patchOf,
    priceValue,
    toGiB,
    validate,
    yearlyWarning,
    type PlanDraft,
} from '@/lib/plan-editor';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { createPlanAction, updatePlanAction } from '../../plan-actions';
import { AuditList } from '../audit/audit-list';
import { useUnsavedGuard } from '../unsaved';
import {
    ContactTiersEditor,
    tierDrafts,
    tierInputs,
    type TierDraft,
} from './contact-tiers';

type Plan = Schemas['PlatformPlan'];
type Catalogue = Schemas['PlatformEntitlementCatalogue'];
type Limit = Catalogue['limits'][number];
type Feature = Catalogue['features'][number];

const TAB_KEYS = [
    'general',
    'pricing',
    'limits',
    'features',
    'tiers',
    'preview',
    'history',
] as const;

function FieldError({ code }: { code?: string }) {
    const t = useT();
    if (!code) return null;
    return (
        <p className="text-xs text-destructive" role="alert">
            {t(`admin.plans.errors.${code}` as MessageKey)}
        </p>
    );
}

function Panel({
    title,
    hint,
    children,
}: {
    title: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <section className="rounded-2xl border bg-card p-5 shadow-xs">
            <h2 className="font-semibold">{title}</h2>
            {hint && (
                <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
            )}
            <div className="mt-4 grid gap-4">{children}</div>
        </section>
    );
}

/** One limit: a number with its unit, or unlimited (0). */
function LimitField({
    limit,
    value,
    onChange,
    error,
}: {
    limit: Limit;
    value: number;
    onChange: (v: number) => void;
    error?: string;
}) {
    const t = useT();
    const unlimited = value === 0;
    const bytes = limit.unit === 'bytes';
    const id = `plan-limit-${limit.key}`;
    const label = t(`plans.limits.${limit.key}` as MessageKey);
    return (
        <div
            className="grid gap-1.5 rounded-xl border p-3"
            data-testid={`limit-${limit.key}`}
        >
            <div className="flex items-center justify-between gap-2">
                <Label htmlFor={id} className="text-sm">
                    {label.startsWith('plans.') ? limit.key : label}
                </Label>
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <InfinityIcon className="size-3.5" />
                    {t('plans.unlimited')}
                    <Switch
                        checked={unlimited}
                        aria-label={`${label}: ${t('plans.unlimited')}`}
                        onCheckedChange={(on) =>
                            onChange(on ? 0 : bytes ? fromGiB(1) : 1)
                        }
                    />
                </label>
            </div>
            <div className="flex items-center gap-2">
                <NumberField
                    id={id}
                    aria-label={label}
                    disabled={unlimited}
                    min={0}
                    step={bytes ? 0.5 : 1}
                    value={bytes ? toGiB(value) : value}
                    onValueChange={(v) =>
                        onChange(bytes ? fromGiB(v ?? 0) : Math.round(v ?? 0))
                    }
                />
                <span className="w-20 shrink-0 text-xs text-muted-foreground">
                    {t(`admin.plans.units.${limit.unit}` as MessageKey)}
                </span>
            </div>
            <FieldError code={error} />
        </div>
    );
}

/** How the plan shows on the public pricing page. */
function Preview({ d }: { d: PlanDraft }) {
    const t = useT();
    const [lang, setLang] = useState<'tr' | 'en'>('tr');
    const name = (lang === 'tr' ? d.name_tr : d.name_en) || d.key || '—';
    const desc = lang === 'tr' ? d.description_tr : d.description_en;
    const money = (v: string) =>
        formatPrice(priceValue(v), d.currency || 'TRY', lang) ?? null;
    const line = (key: string) => {
        const v = d.limits[key] ?? 0;
        const label = t(`plans.limits.${key}` as MessageKey);
        const shown =
            v === 0
                ? t('plans.unlimited')
                : key === 'storage_bytes'
                  ? formatBytes(v, lang)
                  : new Intl.NumberFormat(lang).format(v);
        return `${shown} · ${label}`;
    };
    const features = Object.entries(d.features)
        .filter(([, on]) => on)
        .map(([k]) => k);
    return (
        <div className="grid gap-4">
            <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                    {t('admin.plans.previewHint')}
                </p>
                <Segmented
                    aria-label={t('admin.shell.language')}
                    value={lang}
                    onValueChange={setLang}
                    options={[
                        { value: 'tr', label: 'TR' },
                        { value: 'en', label: 'EN' },
                    ]}
                />
            </div>
            <div
                className="mx-auto w-full max-w-sm rounded-3xl border bg-linear-to-b from-primary/5 to-card p-6 shadow-lg"
                data-testid="plan-preview"
            >
                {!d.public && (
                    <Badge
                        variant="outline"
                        className="mb-3 border-warning/40 text-warning"
                    >
                        {t('admin.plans.previewHidden')}
                    </Badge>
                )}
                <h3 className="font-display text-xl font-extrabold tracking-tight">
                    {name}
                </h3>
                {desc && (
                    <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                )}
                <div className="mt-5">
                    {d.custom_pricing ? (
                        <p className="text-3xl font-bold">
                            {t('plans.customPricing')}
                        </p>
                    ) : (
                        <p className="text-3xl font-bold tabular-nums">
                            {money(d.price_monthly) ?? '—'}
                            <span className="ml-1 text-sm font-normal text-muted-foreground">
                                / {t('admin.plans.month')} {t('plans.plusVat')}
                            </span>
                        </p>
                    )}
                    {money(d.price_yearly) && !d.custom_pricing && (
                        <p className="text-xs text-muted-foreground">
                            {t('plans.perYear', {
                                price: money(d.price_yearly)!,
                            })}
                        </p>
                    )}
                </div>
                <Button className="mt-5 w-full" type="button" tabIndex={-1}>
                    {d.custom_pricing
                        ? t('admin.plans.previewContact')
                        : t('admin.plans.previewStart')}
                </Button>
                <ul className="mt-5 grid gap-2 text-sm">
                    {[
                        'users',
                        'phone_numbers',
                        'ai_credits_per_month',
                        'storage_bytes',
                    ].map((k) => (
                        <li key={k} className="flex items-start gap-2">
                            <Check className="mt-0.5 size-4 shrink-0 text-success" />
                            {line(k)}
                        </li>
                    ))}
                    {features.map((f) => {
                        const n = t(`plans.features.${f}.name` as MessageKey);
                        return (
                            <li key={f} className="flex items-start gap-2">
                                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                                {n.startsWith('plans.')
                                    ? t(
                                          `admin.plans.featureNames.${f}` as MessageKey,
                                      )
                                    : n}
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
}

/** The plan editor: tabs for general, pricing, limits, features, tiers, preview and history. */
export function PlanEditor({
    plan,
    catalogue,
    history,
}: {
    plan: Plan | null;
    catalogue: Catalogue;
    history: { rows: Schemas['PlatformAuditLog'][]; total: number } | null;
}) {
    const t = useT();
    const router = useRouter();
    const limitKeys = useMemo(
        () => catalogue.limits.map((l) => l.key),
        [catalogue],
    );
    // Planned features are shown locked and never sent: the API takes only
    // the switchable ones.
    const featureKeys = useMemo(
        () =>
            catalogue.features
                .filter((f) => f.status !== 'planned')
                .map((f) => f.key),
        [catalogue],
    );
    const [base, setBase] = useState(() =>
        draftOf(plan, limitKeys, featureKeys),
    );
    const [d, setD] = useState(base);
    const [tab, setTab] = useState<(typeof TAB_KEYS)[number]>('general');
    const [pending, start] = useTransition();
    const [tried, setTried] = useState(false);
    const isNew = plan === null;
    // Contact tiers (Phase 18 P1) are saved with the plan, as a whole.
    const [baseTiers, setBaseTiers] = useState<TierDraft[]>(() =>
        tierDrafts(plan?.contact_tiers),
    );
    const [tiers, setTiers] = useState(baseTiers);
    const tiersDirty = JSON.stringify(tiers) !== JSON.stringify(baseTiers);
    const dirty = isDirty(base, d) || tiersDirty;
    useUnsavedGuard(dirty && !pending);
    const errors = validate(d, isNew);
    const invalid = Object.keys(errors).length > 0;
    const shownErrors = tried ? errors : {};
    const set = <K extends keyof PlanDraft>(k: K, v: PlanDraft[K]) =>
        setD((x) => ({ ...x, [k]: v }));
    const tabErrors = (keys: string[]) =>
        tried &&
        Object.keys(errors).some((e) =>
            keys.some((k) => e === k || e.startsWith(k + '.')),
        );

    const save = () => {
        setTried(true);
        if (invalid) return;
        start(async () => {
            const r = isNew
                ? await createPlanAction({
                      ...createBody(d),
                      contact_tiers: tierInputs(tiers),
                  } as Schemas['PlatformPlanInput'])
                : await updatePlanAction(plan.key, {
                      ...patchOf(base, d),
                      ...(tiersDirty
                          ? { contact_tiers: tierInputs(tiers) }
                          : {}),
                  } as Schemas['PlatformPlanPatch']);
            if (!notify(r)) return;
            const next = draftOf(r.data, limitKeys, featureKeys);
            setBase(next);
            setD(next);
            const nextTiers = tierDrafts(r.data.contact_tiers);
            setBaseTiers(nextTiers);
            setTiers(nextTiers);
            setTried(false);
            if (isNew)
                router.replace(`/plans/${encodeURIComponent(r.data.key)}`);
            else router.refresh();
        });
    };

    const groups = ['workspace', 'messaging', 'ai', 'api'] as const;
    const featureGroups = [...new Set(catalogue.features.map((f) => f.group))];
    const trigger = (v: (typeof TAB_KEYS)[number], hasError = false) => (
        <TabsTrigger
            value={v}
            data-testid={`plan-tab-${v}`}
            className="gap-1.5"
        >
            {t(`admin.plans.tabs.${v}`)}
            {hasError && (
                <span className="size-1.5 rounded-full bg-destructive" />
            )}
        </TabsTrigger>
    );

    return (
        <div className="grid gap-5" data-testid="plan-editor">
            <Tabs
                value={tab}
                onValueChange={(v) => {
                    const k = TAB_KEYS.find((x) => x === v);
                    if (k) setTab(k);
                }}
            >
                <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
                    <TabsList>
                        {trigger(
                            'general',
                            tabErrors([
                                'key',
                                'name_tr',
                                'name_en',
                                'description_tr',
                                'description_en',
                            ]),
                        )}
                        {trigger(
                            'pricing',
                            tabErrors([
                                'price_monthly',
                                'price_yearly',
                                'currency',
                            ]),
                        )}
                        {trigger('limits', tabErrors(['limits']))}
                        {trigger('features')}
                        {trigger('tiers')}
                        {trigger('preview')}
                        {!isNew && trigger('history')}
                    </TabsList>
                </div>

                <TabsContent value="general" className="mt-4 grid gap-5">
                    <Panel
                        title={t('admin.plans.sections.identity')}
                        hint={t('admin.plans.sections.identityHint')}
                    >
                        {isNew && (
                            <div className="grid gap-1.5">
                                <Label htmlFor="plan-key">
                                    {t('plans.admin.plans.key')}
                                </Label>
                                <Input
                                    id="plan-key"
                                    value={d.key}
                                    className="max-w-xs font-mono"
                                    onChange={(e) =>
                                        set('key', e.target.value.toLowerCase())
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    {t('plans.admin.plans.keyHint')}
                                </p>
                                <FieldError code={shownErrors.key} />
                            </div>
                        )}
                        <div className="grid gap-4 sm:grid-cols-2">
                            {(['tr', 'en'] as const).map((l) => (
                                <div key={l} className="grid gap-4">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor={`plan-name-${l}`}>
                                            {t(
                                                l === 'tr'
                                                    ? 'plans.admin.plans.nameTr'
                                                    : 'plans.admin.plans.nameEn',
                                            )}
                                        </Label>
                                        <Input
                                            id={`plan-name-${l}`}
                                            value={d[`name_${l}`]}
                                            maxLength={60}
                                            onChange={(e) =>
                                                set(`name_${l}`, e.target.value)
                                            }
                                        />
                                        <FieldError
                                            code={shownErrors[`name_${l}`]}
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor={`plan-desc-${l}`}>
                                            {t(
                                                l === 'tr'
                                                    ? 'plans.admin.plans.descriptionTr'
                                                    : 'plans.admin.plans.descriptionEn',
                                            )}
                                        </Label>
                                        <Textarea
                                            id={`plan-desc-${l}`}
                                            rows={3}
                                            value={d[`description_${l}`]}
                                            maxLength={500}
                                            onChange={(e) =>
                                                set(
                                                    `description_${l}`,
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <p className="text-right text-xs text-muted-foreground tabular-nums">
                                            {d[`description_${l}`].length}/500
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Panel>
                    <Panel title={t('admin.plans.sections.visibility')}>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <label className="flex items-start gap-3 rounded-xl border p-3">
                                <Switch
                                    checked={d.active}
                                    data-testid="plan-active"
                                    onCheckedChange={(v) => set('active', v)}
                                />
                                <span className="grid gap-0.5 text-sm">
                                    <span className="font-medium">
                                        {t('plans.admin.plans.active')}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {t('plans.admin.plans.activeHint')}
                                    </span>
                                </span>
                            </label>
                            <label className="flex items-start gap-3 rounded-xl border p-3">
                                <Switch
                                    checked={d.public}
                                    data-testid="plan-public"
                                    onCheckedChange={(v) => set('public', v)}
                                />
                                <span className="grid gap-0.5 text-sm">
                                    <span className="font-medium">
                                        {t('plans.admin.plans.public')}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {t('admin.plans.publicHint')}
                                    </span>
                                </span>
                            </label>
                            <div className="grid gap-1.5 rounded-xl border p-3">
                                <Label htmlFor="plan-sort" className="text-sm">
                                    {t('plans.admin.plans.sort')}
                                </Label>
                                <NumberField
                                    id="plan-sort"
                                    min={0}
                                    value={d.sort_order}
                                    onValueChange={(v) =>
                                        set('sort_order', v ?? 0)
                                    }
                                />
                            </div>
                        </div>
                    </Panel>
                </TabsContent>

                <TabsContent value="pricing" className="mt-4 grid gap-5">
                    <Panel
                        title={t('admin.plans.sections.pricing')}
                        hint={t('admin.plans.sections.pricingHint')}
                    >
                        <label className="flex items-start gap-3 rounded-xl border p-3">
                            <Switch
                                checked={d.custom_pricing}
                                data-testid="plan-custom-pricing"
                                onCheckedChange={(v) =>
                                    set('custom_pricing', v)
                                }
                            />
                            <span className="grid gap-0.5 text-sm">
                                <span className="font-medium">
                                    {t('plans.admin.plans.customPricing')}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {t('admin.plans.customPricingHint')}
                                </span>
                            </span>
                        </label>
                        <div className="grid gap-4 sm:grid-cols-3">
                            {(['price_monthly', 'price_yearly'] as const).map(
                                (f) => (
                                    <div key={f} className="grid gap-1.5">
                                        <Label htmlFor={`plan-${f}`}>
                                            {t(
                                                f === 'price_monthly'
                                                    ? 'plans.admin.plans.priceMonthly'
                                                    : 'plans.admin.plans.priceYearly',
                                            )}
                                        </Label>
                                        <div className="relative">
                                            <Input
                                                id={`plan-${f}`}
                                                inputMode="decimal"
                                                value={d[f]}
                                                placeholder="0.00"
                                                className="pr-14 tabular-nums"
                                                onChange={(e) =>
                                                    set(f, e.target.value)
                                                }
                                            />
                                            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                                                {d.currency}{' '}
                                                {t('plans.plusVat')}
                                            </span>
                                        </div>
                                        <FieldError code={shownErrors[f]} />
                                    </div>
                                ),
                            )}
                            <div className="grid gap-1.5">
                                <Label htmlFor="plan-currency">
                                    {t('plans.admin.plans.currency')}
                                </Label>
                                <Input
                                    id="plan-currency"
                                    value={d.currency}
                                    maxLength={3}
                                    className="max-w-24 font-mono uppercase"
                                    onChange={(e) =>
                                        set(
                                            'currency',
                                            e.target.value.toUpperCase(),
                                        )
                                    }
                                />
                                <FieldError code={shownErrors.currency} />
                            </div>
                        </div>
                        {yearlyWarning(d) && (
                            <p className="flex items-center gap-2 rounded-xl bg-warning/10 px-3 py-2 text-sm text-warning">
                                <AlertTriangle className="size-4" />{' '}
                                {t('admin.plans.yearlyWarning')}
                            </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                            {t('admin.plans.yearlyHint')}
                        </p>
                    </Panel>
                </TabsContent>

                <TabsContent value="limits" className="mt-4 grid gap-5">
                    {groups.map((g) => {
                        const items = catalogue.limits.filter(
                            (l) => l.group === g,
                        );
                        if (items.length === 0) return null;
                        return (
                            <Panel
                                key={g}
                                title={t(`admin.plans.limitGroups.${g}`)}
                            >
                                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                    {items.map((l) => (
                                        <LimitField
                                            key={l.key}
                                            limit={l}
                                            value={d.limits[l.key] ?? 0}
                                            error={
                                                shownErrors[`limits.${l.key}`]
                                            }
                                            onChange={(v) =>
                                                set('limits', {
                                                    ...d.limits,
                                                    [l.key]: v,
                                                })
                                            }
                                        />
                                    ))}
                                </div>
                            </Panel>
                        );
                    })}
                </TabsContent>

                <TabsContent value="features" className="mt-4 grid gap-5">
                    {featureGroups.map((g) => (
                        <Panel
                            key={g}
                            title={t(
                                `admin.plans.featureGroups.${g}` as MessageKey,
                            )}
                        >
                            <ul className="grid gap-3 sm:grid-cols-2">
                                {catalogue.features
                                    .filter((f) => f.group === g)
                                    .map((f: Feature) => {
                                        const planned = f.status === 'planned';
                                        const n = t(
                                            `plans.features.${f.key}.name` as MessageKey,
                                        );
                                        const h = t(
                                            `plans.features.${f.key}.hint` as MessageKey,
                                        );
                                        return (
                                            <li key={f.key}>
                                                <label
                                                    className={cn(
                                                        'flex h-full items-start gap-3 rounded-xl border p-3',
                                                        planned &&
                                                            'border-dashed bg-muted/30',
                                                    )}
                                                >
                                                    <Switch
                                                        checked={
                                                            d.features[f.key] ??
                                                            false
                                                        }
                                                        disabled={planned}
                                                        data-testid={`plan-feature-${f.key}`}
                                                        onCheckedChange={(v) =>
                                                            set('features', {
                                                                ...d.features,
                                                                [f.key]: v,
                                                            })
                                                        }
                                                    />
                                                    <span className="grid gap-0.5 text-sm">
                                                        <span className="flex flex-wrap items-center gap-2 font-medium">
                                                            {n.startsWith(
                                                                'plans.',
                                                            )
                                                                ? t(
                                                                      `admin.plans.featureNames.${f.key}` as MessageKey,
                                                                  )
                                                                : n}
                                                            {planned && (
                                                                <Badge
                                                                    variant="outline"
                                                                    className="gap-1 text-[10px]"
                                                                >
                                                                    <Sparkles className="size-3" />{' '}
                                                                    {t(
                                                                        'admin.plans.planned',
                                                                        {
                                                                            phase:
                                                                                f.phase ??
                                                                                '',
                                                                        },
                                                                    )}
                                                                </Badge>
                                                            )}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            {h.startsWith(
                                                                'plans.',
                                                            )
                                                                ? t(
                                                                      `admin.plans.featureHints.${f.key}` as MessageKey,
                                                                  )
                                                                : h}
                                                        </span>
                                                    </span>
                                                </label>
                                            </li>
                                        );
                                    })}
                            </ul>
                        </Panel>
                    ))}
                </TabsContent>

                <TabsContent value="tiers" className="mt-4">
                    <section className="rounded-2xl border bg-card p-5 shadow-xs">
                        <ContactTiersEditor value={tiers} onChange={setTiers} />
                    </section>
                </TabsContent>

                <TabsContent value="preview" className="mt-4">
                    <Preview d={d} />
                </TabsContent>

                {!isNew && history && (
                    <TabsContent
                        value="history"
                        className="mt-4"
                        data-testid="plan-history"
                    >
                        <AuditList
                            rows={history.rows}
                            total={history.total}
                            page={1}
                            pageSize={25}
                            compact
                        />
                    </TabsContent>
                )}
            </Tabs>

            <div className="sticky bottom-0 z-30 -mx-4 border-t bg-background/90 backdrop-blur md:-mx-6 xl:-mx-8">
                <div className="flex items-center justify-end gap-2 px-4 py-3 md:px-6 xl:px-8">
                    <span
                        className="mr-auto text-sm text-muted-foreground"
                        data-testid="plan-dirty"
                    >
                        {invalid && tried ? (
                            <span className="text-destructive">
                                {t('admin.plans.fixErrors')}
                            </span>
                        ) : dirty ? (
                            t('admin.settings.unsaved')
                        ) : (
                            t('admin.plans.saved')
                        )}
                    </span>
                    <Button
                        variant="ghost"
                        disabled={!dirty || pending}
                        onClick={() => {
                            setD(base);
                            setTiers(baseTiers);
                            setTried(false);
                        }}
                    >
                        <RotateCcw /> {t('admin.settings.reset')}
                    </Button>
                    <Button
                        disabled={(!dirty && !isNew) || pending}
                        onClick={save}
                        data-testid="plan-save"
                    >
                        {pending ? (
                            <Loader2 className="animate-spin" />
                        ) : (
                            <Save />
                        )}
                        {isNew ? t('plans.admin.plans.add') : t('common.save')}
                    </Button>
                </div>
            </div>
        </div>
    );
}
