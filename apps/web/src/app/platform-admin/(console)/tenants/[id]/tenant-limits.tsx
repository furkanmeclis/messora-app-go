'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    Infinity as InfinityIcon,
    Loader2,
    RotateCcw,
    Save,
    SlidersHorizontal,
    Trash2,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { formatBytes } from '@/lib/plan';
import { fromGiB, RETIRED_FEATURES, toGiB } from '@/lib/plan-editor';
import {
    draftOfOverrides,
    overrideCount,
    overridesOf,
    sameOverrides,
    withKey,
    type OverridesDraft,
} from '@/lib/plan-overrides';
import type { Schemas } from '@/lib/types';
import {
    deleteLimitTemplateAction,
    loadLimitsFormAction,
    saveLimitTemplateAction,
    setTenantPlanAction,
} from '../../../plan-actions';
import { FeatureIcon } from '../../plans/feature-icon';
import { usePlanTexts } from '../../plans/feature-text';

type Catalogue = Schemas['PlatformEntitlementCatalogue'];
type Limit = Catalogue['limits'][number];
type Template = Schemas['PlatformLimitTemplate'];
type Plan = Schemas['PlatformPlan'];
type FormData = { catalogue: Catalogue; templates: Template[] };

function useLimitValue() {
    const t = useT();
    const locale = useLocale();
    return (key: string, v: number) =>
        v === 0
            ? t('plans.unlimited')
            : key === 'storage_bytes'
              ? formatBytes(v, locale)
              : new Intl.NumberFormat(locale).format(v);
}

/** What replaces the plan for this company, and the dialog that edits it. */
export function TenantLimits({
    tenantId,
    data,
    plans,
}: {
    tenantId: string;
    data: Schemas['PlatformTenantPlan'];
    plans: Plan[];
}) {
    const t = useT();
    const texts = usePlanTexts();
    const value = useLimitValue();
    const [form, setForm] = useState<FormData | null>(null);
    const [pending, start] = useTransition();
    const own = draftOfOverrides(data.overrides);
    const plan = plans.find((p) => p.key === data.plan_key);
    const open = () =>
        start(async () => {
            const r = await loadLimitsFormAction();
            if (r.ok) setForm(r.data);
            else notify(r);
        });
    return (
        <Card data-testid="tenant-limits">
            <CardHeader>
                <CardTitle>{t('plans.admin.limits.title')}</CardTitle>
                <CardDescription>
                    {t('plans.admin.limits.description')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                {overrideCount(own) === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('plans.admin.limits.none')}
                    </p>
                ) : (
                    <dl
                        className="grid gap-2 text-sm"
                        data-testid="tenant-limits-own"
                    >
                        {Object.entries(own.limits).map(([k, v]) => (
                            <div key={k} className="flex justify-between gap-3">
                                <dt className="text-muted-foreground">
                                    {texts.limit(k)}
                                </dt>
                                <dd className="font-medium tabular-nums">
                                    {value(k, v)}
                                </dd>
                            </div>
                        ))}
                        {Object.entries(own.features).map(([k, on]) => (
                            <div key={k} className="flex justify-between gap-3">
                                <dt className="text-muted-foreground">
                                    {texts.feature(k)}
                                </dt>
                                <dd className="font-medium">
                                    {on
                                        ? t('plans.admin.limits.on')
                                        : t('plans.admin.limits.off')}
                                </dd>
                            </div>
                        ))}
                    </dl>
                )}
                <Button
                    variant="outline"
                    onClick={open}
                    disabled={pending || !plan}
                    data-testid="tenant-limits-edit"
                >
                    {pending ? (
                        <Loader2 className="animate-spin" />
                    ) : (
                        <SlidersHorizontal />
                    )}
                    {t('plans.admin.limits.edit')}
                </Button>
                {!plan && (
                    <p className="text-xs text-muted-foreground">
                        {t('plans.admin.limits.needPlan')}
                    </p>
                )}
            </CardContent>
            {form && plan && (
                <LimitsDialog
                    tenantId={tenantId}
                    plan={plan}
                    initial={own}
                    form={form}
                    onClose={() => setForm(null)}
                />
            )}
        </Card>
    );
}

function LimitsDialog({
    tenantId,
    plan,
    initial,
    form,
    onClose,
}: {
    tenantId: string;
    plan: Plan;
    initial: OverridesDraft;
    form: FormData;
    onClose: () => void;
}) {
    const t = useT();
    const texts = usePlanTexts();
    const router = useRouter();
    const [d, setD] = useState(initial);
    const [pending, start] = useTransition();
    const planLimits = plan.limits as unknown as Record<string, number>;
    const planFeatures = plan.features as unknown as Record<string, boolean>;
    const count = overrideCount(d);
    const save = () =>
        start(async () => {
            const r = await setTenantPlanAction(
                tenantId,
                { plan_key: plan.key, overrides: overridesOf(d) },
                'plans.admin.limits.saved',
            );
            if (notify(r)) {
                router.refresh();
                onClose();
            }
        });
    const groups = ['workspace', 'messaging', 'ai', 'api'] as const;
    const features = form.catalogue.features.filter(
        (f) => f.status !== 'planned' && !RETIRED_FEATURES.includes(f.key),
    );
    const featureGroups = [...new Set(features.map((f) => f.group))];
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                className="flex max-h-[90dvh] flex-col sm:max-w-3xl"
                data-testid="limits-dialog"
            >
                <DialogHeader>
                    <DialogTitle>{t('plans.admin.limits.title')}</DialogTitle>
                    <DialogDescription>
                        {t('plans.admin.limits.dialogHint')}
                    </DialogDescription>
                </DialogHeader>
                <div className="-mx-4 grid min-h-0 gap-4 overflow-y-auto px-4">
                    <Templates
                        initial={form.templates}
                        draft={d}
                        onLoad={setD}
                    />
                    <Tabs defaultValue="limits">
                        <TabsList>
                            <TabsTrigger value="limits">
                                {t('plans.admin.limits.limitsTab')}
                            </TabsTrigger>
                            <TabsTrigger
                                value="features"
                                data-testid="limits-features-tab"
                            >
                                {t('plans.featuresTitle')}
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent value="limits" className="grid gap-5 pt-3">
                            {groups.map((g) => (
                                <Group
                                    key={g}
                                    title={t(`admin.plans.limitGroups.${g}`)}
                                >
                                    {form.catalogue.limits
                                        .filter((l) => l.group === g)
                                        .map((l) => (
                                            <LimitRow
                                                key={l.key}
                                                limit={l}
                                                planValue={
                                                    planLimits[l.key] ?? 0
                                                }
                                                value={d.limits[l.key]}
                                                onChange={(v) =>
                                                    setD({
                                                        ...d,
                                                        limits: withKey(
                                                            d.limits,
                                                            l.key,
                                                            v,
                                                        ),
                                                    })
                                                }
                                            />
                                        ))}
                                </Group>
                            ))}
                        </TabsContent>
                        <TabsContent
                            value="features"
                            className="grid gap-5 pt-3"
                        >
                            {featureGroups.map((g) => (
                                <Group
                                    key={g}
                                    title={t(
                                        `admin.plans.featureGroups.${g}` as MessageKey,
                                    )}
                                >
                                    {features
                                        .filter((f) => f.group === g)
                                        .map((f) => {
                                            const own = d.features[f.key];
                                            return (
                                                <div
                                                    key={f.key}
                                                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                                                    data-testid={`own-feature-${f.key}`}
                                                >
                                                    <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                                                        <FeatureIcon
                                                            feature={f.key}
                                                            muted={
                                                                own ===
                                                                undefined
                                                            }
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="font-medium">
                                                                {texts.feature(
                                                                    f.key,
                                                                )}
                                                            </div>
                                                            <div className="text-xs text-muted-foreground">
                                                                {f.extension
                                                                    ? t(
                                                                          'admin.plans.marketExtension',
                                                                          {
                                                                              key: f.extension,
                                                                          },
                                                                      )
                                                                    : planFeatures[
                                                                            f
                                                                                .key
                                                                        ]
                                                                      ? t(
                                                                            'plans.admin.limits.asPlanOn',
                                                                        )
                                                                      : t(
                                                                            'plans.admin.limits.asPlanOff',
                                                                        )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <Segmented
                                                        aria-label={texts.feature(
                                                            f.key,
                                                        )}
                                                        value={
                                                            own === undefined
                                                                ? 'plan'
                                                                : own
                                                                  ? 'on'
                                                                  : 'off'
                                                        }
                                                        onValueChange={(v) =>
                                                            setD({
                                                                ...d,
                                                                features:
                                                                    withKey(
                                                                        d.features,
                                                                        f.key,
                                                                        v ===
                                                                            'plan'
                                                                            ? undefined
                                                                            : v ===
                                                                                  'on',
                                                                    ),
                                                            })
                                                        }
                                                        options={[
                                                            {
                                                                value: 'plan',
                                                                label: t(
                                                                    'plans.admin.limits.plan',
                                                                ),
                                                            },
                                                            {
                                                                value: 'on',
                                                                label: t(
                                                                    'plans.admin.limits.on',
                                                                ),
                                                            },
                                                            {
                                                                value: 'off',
                                                                label: t(
                                                                    'plans.admin.limits.off',
                                                                ),
                                                            },
                                                        ]}
                                                    />
                                                </div>
                                            );
                                        })}
                                </Group>
                            ))}
                        </TabsContent>
                    </Tabs>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
                    <Button
                        variant="ghost"
                        disabled={pending || count === 0}
                        onClick={() => setD({ limits: {}, features: {} })}
                        data-testid="limits-clear"
                    >
                        <RotateCcw /> {t('plans.admin.limits.clear')}
                    </Button>
                    <div className="flex items-center gap-3">
                        <Badge variant="outline" data-testid="limits-count">
                            {t('plans.admin.limits.count', { count })}
                        </Badge>
                        <Button
                            onClick={save}
                            disabled={pending || sameOverrides(d, initial)}
                            data-testid="limits-save"
                        >
                            {pending ? (
                                <Loader2 className="animate-spin" />
                            ) : (
                                <Save />
                            )}
                            {t('plans.admin.limits.save')}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function Group({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <section className="grid gap-2">
            <h3 className="text-sm font-medium text-muted-foreground">
                {title}
            </h3>
            <div className="divide-y rounded-xl border">{children}</div>
        </section>
    );
}

/** One limit: as in the plan, or the company's own number (or unlimited). */
function LimitRow({
    limit,
    planValue,
    value,
    onChange,
}: {
    limit: Limit;
    planValue: number;
    value: number | undefined;
    onChange: (v: number | undefined) => void;
}) {
    const t = useT();
    const label = usePlanTexts().limit(limit.key);
    const show = useLimitValue();
    const own = value !== undefined;
    const bytes = limit.unit === 'bytes';
    const one = bytes ? fromGiB(1) : 1;
    return (
        <div
            className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 p-3"
            data-testid={`own-limit-${limit.key}`}
        >
            <label className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                <Switch
                    checked={own}
                    aria-label={t('plans.admin.limits.useOwn', { name: label })}
                    onCheckedChange={(on) =>
                        onChange(on ? planValue || one : undefined)
                    }
                />
                <span className="grid">
                    <span className="font-medium">{label}</span>
                    <span className="text-xs text-muted-foreground">
                        {t('plans.admin.limits.planValue', {
                            value: show(limit.key, planValue),
                        })}
                    </span>
                </span>
            </label>
            {own && (
                <div className="flex flex-wrap items-center gap-2">
                    <NumberField
                        aria-label={label}
                        className="w-36"
                        disabled={value === 0}
                        min={bytes ? 0.5 : 1}
                        step={bytes ? 0.5 : 1}
                        value={
                            value === 0 ? null : bytes ? toGiB(value) : value
                        }
                        onValueChange={(v) => {
                            // An emptied field is not "unlimited" (0).
                            const n = bytes
                                ? fromGiB(v ?? 0)
                                : Math.round(v ?? 0);
                            onChange(n > 0 ? n : one);
                        }}
                    />
                    <span className="w-16 text-xs text-muted-foreground">
                        {t(`admin.plans.units.${limit.unit}` as MessageKey)}
                    </span>
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Switch
                            checked={value === 0}
                            aria-label={`${label}: ${t('plans.unlimited')}`}
                            onCheckedChange={(on) =>
                                onChange(on ? 0 : planValue || one)
                            }
                        />
                        <InfinityIcon className="size-3.5" aria-hidden />
                        {t('plans.unlimited')}
                    </label>
                </div>
            )}
        </div>
    );
}

/** Fill the form from a template, and keep the form as one. */
function Templates({
    initial,
    draft,
    onLoad,
}: {
    initial: Template[];
    draft: OverridesDraft;
    onLoad: (d: OverridesDraft) => void;
}) {
    const t = useT();
    const ask = useConfirm();
    const [list, setList] = useState(initial);
    const [id, setId] = useState('');
    const [name, setName] = useState('');
    const [pending, start] = useTransition();
    const current = list.find((x) => x.id === id);
    const empty = overrideCount(draft) === 0;
    const save = (target: Template | null) =>
        start(async () => {
            const r = await saveLimitTemplateAction(target?.id ?? null, {
                name: target?.name ?? name.trim(),
                overrides: overridesOf(draft),
            });
            if (!notify(r) || !r.ok) return;
            setList((l) =>
                [...l.filter((x) => x.id !== r.data.id), r.data].sort((a, b) =>
                    a.name.localeCompare(b.name),
                ),
            );
            setId(r.data.id);
            setName('');
        });
    const remove = async (x: Template) => {
        const ok = await ask({
            title: t('plans.admin.limits.deleteTemplate'),
            description: t('plans.admin.limits.deleteConfirm', {
                name: x.name,
            }),
            confirmLabel: t('plans.admin.limits.deleteTemplate'),
            destructive: true,
        });
        if (!ok) return;
        start(async () => {
            if (!notify(await deleteLimitTemplateAction(x.id))) return;
            setList((l) => l.filter((y) => y.id !== x.id));
            setId('');
        });
    };
    return (
        <div className="grid gap-3 rounded-xl border bg-muted/30 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid content-start gap-2">
                    <Label>{t('plans.admin.limits.pickTemplate')}</Label>
                    <div className="flex gap-2">
                        <Select
                            value={id}
                            onValueChange={(v) => {
                                setId(v);
                                const x = list.find((y) => y.id === v);
                                if (x) onLoad(draftOfOverrides(x.overrides));
                            }}
                            disabled={list.length === 0}
                        >
                            <SelectTrigger
                                className="min-w-0 flex-1"
                                aria-label={t(
                                    'plans.admin.limits.pickTemplate',
                                )}
                                data-testid="limits-template"
                            >
                                <SelectValue
                                    placeholder={
                                        list.length === 0
                                            ? t(
                                                  'plans.admin.limits.noTemplates',
                                              )
                                            : t('plans.admin.limits.template')
                                    }
                                />
                            </SelectTrigger>
                            <SelectContent>
                                {list.map((x) => (
                                    <SelectItem key={x.id} value={x.id}>
                                        {x.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {current && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={pending}
                                aria-label={t(
                                    'plans.admin.limits.deleteTemplate',
                                )}
                                onClick={() => remove(current)}
                                data-testid="limits-template-delete"
                            >
                                <Trash2 />
                            </Button>
                        )}
                    </div>
                    {current &&
                        !empty &&
                        !sameOverrides(
                            draft,
                            draftOfOverrides(current.overrides),
                        ) && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="justify-self-start"
                                disabled={pending}
                                onClick={() => save(current)}
                                data-testid="limits-template-update"
                            >
                                {t('plans.admin.limits.updateTemplate')}
                            </Button>
                        )}
                </div>
                <form
                    className="grid content-start gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (name.trim() && !empty) save(null);
                    }}
                >
                    <Label htmlFor="limit-template-name">
                        {t('plans.admin.limits.saveTemplate')}
                    </Label>
                    <div className="flex gap-2">
                        <Input
                            id="limit-template-name"
                            value={name}
                            maxLength={60}
                            placeholder={t('plans.admin.limits.templateName')}
                            onChange={(e) => setName(e.target.value)}
                        />
                        <Button
                            type="submit"
                            variant="outline"
                            disabled={pending || empty || !name.trim()}
                            data-testid="limits-template-save"
                        >
                            {t('common.save')}
                        </Button>
                    </div>
                </form>
            </div>
            <p className="text-xs text-muted-foreground">
                {t('plans.admin.limits.templateHint')}
            </p>
        </div>
    );
}
