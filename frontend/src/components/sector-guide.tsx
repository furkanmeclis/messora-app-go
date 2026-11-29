'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
    ArrowUpRight,
    Check,
    FileText,
    GraduationCap,
    House,
    Lightbulb,
    Loader2,
    MessageCircle,
    Plane,
    Shapes,
    ShoppingCart,
    Sparkles,
    Stethoscope,
    Store,
    Workflow,
    Wrench,
    type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useLocale, useT } from '@/i18n/client';
import {
    defaultSelection,
    INDUSTRIES,
    sectorGuide,
    solutionPath,
    type Industry,
} from '@/lib/sector-guide';
import { SITE_URL } from '@/lib/auth/contracts';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    createSuggestionsAction,
    saveIndustryAction,
    type Selection,
} from '@/app/(panel)/recommendations/actions';

export const SECTOR_ICONS: Record<Industry, LucideIcon> = {
    ecommerce: ShoppingCart,
    retail: Store,
    health: Stethoscope,
    education: GraduationCap,
    travel: Plane,
    realestate: House,
    services: Wrench,
    other: Shapes,
};

/** The sector cards of the wizard and the guide page. */
export function SectorPicker({
    value,
    onChange,
    disabled,
}: {
    value: Industry | null;
    onChange: (v: Industry) => void;
    disabled?: boolean;
}) {
    const t = useT();
    return (
        <div
            role="radiogroup"
            aria-label={t('guide.choose')}
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
            {INDUSTRIES.map((i) => {
                const Icon = SECTOR_ICONS[i];
                const on = value === i;
                return (
                    <button
                        key={i}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={disabled}
                        onClick={() => onChange(i)}
                        data-testid={`sector-${i}`}
                        className={cn(
                            'flex flex-col items-start gap-2 rounded-xl border bg-card p-3 text-left text-sm font-medium transition-all outline-none hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
                            on &&
                                'border-primary bg-accent/60 shadow-[0_0_0_1px_var(--primary)]',
                        )}
                    >
                        <span
                            className={cn(
                                'flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors',
                                on && 'bg-primary text-primary-foreground',
                            )}
                        >
                            <Icon className="size-4" />
                        </span>
                        {t(`guide.sectors.${i}`)}
                    </button>
                );
            })}
        </div>
    );
}

type Preset = Schemas['AutomationPreset'];

/**
 * The sector guide: example templates, recommended automations and tips,
 * each selectable; "Create these" makes template drafts and switched-off
 * automations. Without WhatsApp the selection is saved (queued) instead.
 */
export function SectorGuidePanel({
    industry,
    presets,
    initial,
    hasWhatsApp,
    canCreate,
    onSelectionChange,
    compact,
}: {
    industry: Industry;
    /** The preset library (titles, AI flag); missing presets are skipped. */
    presets: Preset[];
    /** A queued selection; everything when null. */
    initial?: Selection | null;
    hasWhatsApp: boolean;
    /** templates.manage and automations.manage. */
    canCreate: boolean;
    onSelectionChange?: (s: Selection) => void;
    compact?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const guide = useMemo(
        () => sectorGuide(industry, locale),
        [industry, locale],
    );
    const available = guide.presets.filter((p) =>
        presets.some((x) => x.key === p.key),
    );
    const [sel, setSel] = useState<Selection>(() => {
        const all = defaultSelection(guide);
        if (!initial) return all;
        const tq = initial.templates.filter((k) => all.templates.includes(k));
        const aq = initial.automations.filter((k) =>
            all.automations.includes(k),
        );
        return tq.length + aq.length > 0
            ? { templates: tq, automations: aq }
            : all;
    });
    const [busy, start] = useTransition();
    const [done, setDone] = useState(false);
    const update = (s: Selection) => {
        setSel(s);
        onSelectionChange?.(s);
    };
    const toggle = (kind: keyof Selection, key: string) =>
        update({
            ...sel,
            [kind]: sel[kind].includes(key)
                ? sel[kind].filter((k) => k !== key)
                : [...sel[kind], key],
        });
    const count = sel.templates.length + sel.automations.length;

    const create = () =>
        start(async () => {
            const r = await createSuggestionsAction(industry, sel, locale);
            if (!r.ok) {
                toast.error(r.message);
                return;
            }
            const { templates, automations, errors } = r.data;
            if (errors.length) {
                toast.warning(
                    t('guide.partial', { errors: errors.join('; ') }),
                );
            }
            toast.success(t('guide.created', { templates, automations }));
            setDone(true);
        });
    const queue = () =>
        start(async () => {
            const r = await saveIndustryAction(industry, sel);
            if (r.ok) toast.success(t('guide.queued'));
            else toast.error(r.message);
        });

    const titleOf = (key: string) => {
        const p = presets.find((x) => x.key === key);
        if (!p) return key;
        return locale === 'tr' ? p.title.tr : p.title.en;
    };
    const descOf = (key: string) => {
        const p = presets.find((x) => x.key === key);
        if (!p) return '';
        return locale === 'tr' ? p.description.tr : p.description.en;
    };

    return (
        <div className="space-y-5" data-testid="sector-guide">
            {guide.summary && (
                <p className="text-sm text-muted-foreground">
                    {guide.summary}{' '}
                    {industry !== 'other' && (
                        <a
                            href={SITE_URL + solutionPath(industry, locale)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 font-medium text-primary underline-offset-4 hover:underline"
                        >
                            {t('guide.learnMore')}
                            <ArrowUpRight className="size-3" />
                        </a>
                    )}
                </p>
            )}
            <div className={cn('grid gap-4', !compact && 'xl:grid-cols-2')}>
                {guide.templates.length > 0 && (
                    <GuideSection
                        icon={FileText}
                        title={t('guide.templates')}
                        hint={t('guide.templatesHint')}
                    >
                        {guide.templates.map((tpl) => (
                            <Choice
                                key={tpl.key}
                                id={`tpl-${tpl.key}`}
                                checked={sel.templates.includes(tpl.key)}
                                onChange={() => toggle('templates', tpl.key)}
                                title={
                                    <span className="font-mono text-xs">
                                        {tpl.name}
                                    </span>
                                }
                                badge={t(`guide.categories.${tpl.category}`)}
                            >
                                <span className="line-clamp-3 whitespace-pre-line">
                                    {tpl.body}
                                </span>
                                {tpl.buttons.length > 0 && (
                                    <span className="mt-1.5 flex flex-wrap gap-1">
                                        {tpl.buttons.map((b) => (
                                            <span
                                                key={b}
                                                className="rounded-full border bg-background px-2 py-0.5 text-[11px]"
                                            >
                                                {b}
                                            </span>
                                        ))}
                                    </span>
                                )}
                            </Choice>
                        ))}
                    </GuideSection>
                )}
                <GuideSection
                    icon={Workflow}
                    title={t('guide.automations')}
                    hint={t('guide.automationsHint')}
                >
                    {available.map((p) => (
                        <Choice
                            key={p.key}
                            id={`auto-${p.key}`}
                            checked={sel.automations.includes(p.key)}
                            onChange={() => toggle('automations', p.key)}
                            title={titleOf(p.key)}
                            badge={
                                presets.find((x) => x.key === p.key)
                                    ?.requires_ai
                                    ? t('guide.requiresAi')
                                    : undefined
                            }
                        >
                            {p.values?.[0]?.value[
                                locale === 'tr' ? 'tr' : 'en'
                            ] ?? descOf(p.key)}
                        </Choice>
                    ))}
                </GuideSection>
            </div>
            {guide.tips.length > 0 && (
                <GuideSection icon={Lightbulb} title={t('guide.tips')}>
                    <ul className="grid gap-2 sm:grid-cols-3">
                        {guide.tips.map((tip) => (
                            <li
                                key={tip.title}
                                className="rounded-xl border bg-background/60 p-3 text-sm"
                            >
                                <p className="font-medium">{tip.title}</p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {tip.body}
                                </p>
                            </li>
                        ))}
                    </ul>
                </GuideSection>
            )}
            <div className="flex flex-col gap-3 rounded-2xl border bg-muted/30 p-4 sm:flex-row sm:items-center">
                <p className="flex-1 text-sm text-muted-foreground">
                    {!canCreate
                        ? t('guide.noPermission')
                        : !hasWhatsApp
                          ? t('guide.needsWhatsApp')
                          : t('guide.selected', { count })}
                </p>
                {done ? (
                    <div className="flex flex-wrap gap-2">
                        <Button asChild variant="outline" size="sm">
                            <Link href="/templates">
                                {t('guide.openTemplates')}
                            </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                            <Link href="/automations">
                                {t('guide.openAutomations')}
                            </Link>
                        </Button>
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {!hasWhatsApp && canCreate && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={queue}
                                disabled={busy || count === 0}
                            >
                                {t('guide.saveSelection')}
                            </Button>
                        )}
                        <Button
                            type="button"
                            size="sm"
                            onClick={create}
                            disabled={
                                busy ||
                                !hasWhatsApp ||
                                !canCreate ||
                                count === 0
                            }
                            data-testid="guide-create"
                        >
                            {busy ? (
                                <Loader2 className="animate-spin" />
                            ) : (
                                <Sparkles />
                            )}
                            {busy ? t('guide.creating') : t('guide.create')}
                        </Button>
                    </div>
                )}
            </div>
        </div>
    );
}

function GuideSection({
    icon: Icon,
    title,
    hint,
    children,
}: {
    icon: LucideIcon;
    title: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <section className="space-y-2">
            <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <Icon className="size-4 text-primary" /> {title}
                </h3>
                {hint && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        {hint}
                    </p>
                )}
            </div>
            <div className="space-y-2">{children}</div>
        </section>
    );
}

function Choice({
    id,
    checked,
    onChange,
    title,
    badge,
    children,
}: {
    id: string;
    checked: boolean;
    onChange: () => void;
    title: React.ReactNode;
    badge?: string;
    children: React.ReactNode;
}) {
    return (
        <label
            htmlFor={id}
            className={cn(
                'flex cursor-pointer gap-3 rounded-xl border bg-card p-3 text-sm transition-colors hover:border-primary/40',
                checked && 'border-primary/50 bg-accent/30',
            )}
        >
            <Checkbox
                id={id}
                checked={checked}
                onCheckedChange={onChange}
                className="mt-0.5"
            />
            <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                    {title}
                    {badge && (
                        <Badge variant="secondary" className="font-normal">
                            {badge}
                        </Badge>
                    )}
                    {checked && <Check className="sr-only" />}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                    {children}
                </span>
            </span>
        </label>
    );
}

/** The dashboard's entry to the guide. */
export function SectorGuideCard({ industry }: { industry: Industry | null }) {
    const t = useT();
    const Icon = industry ? SECTOR_ICONS[industry] : MessageCircle;
    return (
        <Link
            href="/recommendations"
            className="group flex items-center gap-4 rounded-2xl border bg-linear-to-br from-primary/10 to-transparent p-4 shadow-xs transition-colors hover:border-primary/40"
            data-testid="sector-guide-card"
        >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                    {t('guide.dashboardCard')}
                </span>
                <span className="block text-sm text-muted-foreground">
                    {industry
                        ? t('guide.dashboardCardBody', {
                              sector: t(`guide.sectors.${industry}`),
                          })
                        : t('guide.dashboardCardNone')}
                </span>
            </span>
            <span className="hidden text-sm font-medium text-primary sm:block">
                {t('guide.open')}
            </span>
            <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
    );
}
