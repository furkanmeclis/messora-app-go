'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import {
    ArrowUpRight,
    Check,
    FileText,
    GraduationCap,
    Handshake,
    House,
    Lightbulb,
    Loader2,
    Plane,
    Shapes,
    ShoppingCart,
    Sparkles,
    Stethoscope,
    Store,
    Workflow,
    type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioCards } from '@/components/ui/radio-cards';
import { useLocale, useT } from '@/i18n/client';
import {
    defaultSelection,
    exampleText,
    INDUSTRIES,
    isIndustry,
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
    services: Handshake,
    other: Shapes,
};

/**
 * The sector cards of the wizard and the guide page: one radio group, so
 * one Tab stop, and the arrow keys move the choice.
 */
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
        <RadioCards
            aria-label={t('guide.choose')}
            value={value ?? ''}
            onValueChange={(v) => {
                if (isIndustry(v)) onChange(v);
            }}
            disabled={disabled}
            className="grid-cols-2 sm:grid-cols-4"
        >
            {INDUSTRIES.map((i) => {
                const Icon = SECTOR_ICONS[i];
                return (
                    <RadioGroupPrimitive.Item
                        key={i}
                        value={i}
                        data-testid={`sector-${i}`}
                        className="group/card flex min-w-0 flex-col items-start gap-2 rounded-xl border bg-card p-3 text-left text-sm font-medium transition-all outline-none hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-accent/60 data-[state=checked]:shadow-[0_0_0_1px_var(--primary)]"
                    >
                        <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors group-data-[state=checked]/card:bg-primary group-data-[state=checked]/card:text-primary-foreground">
                            <Icon className="size-4" />
                        </span>
                        {/* Long names (German) hyphenate or wrap inside the tile. */}
                        <span className="w-full min-w-0 wrap-anywhere hyphens-auto">
                            {t(`guide.sectors.${i}`)}
                            {i === 'services' && (
                                <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                                    {t('guide.sectorHints.services')}
                                </span>
                            )}
                        </span>
                    </RadioGroupPrimitive.Item>
                );
            })}
        </RadioCards>
    );
}

/**
 * The sector guide: example templates (selectable; "Create these" makes
 * template drafts, queued without WhatsApp), the recommended ready
 * automations (Market packs, opened in the Market to install) and tips.
 * `compact` (the setup wizard) shows only the templates to tick, each with
 * a readable title and an example line: the wizard has its own buttons.
 */
export function SectorGuidePanel({
    industry,
    packs,
    initial,
    hasWhatsApp,
    canCreate,
    onSelectionChange,
    compact,
}: {
    industry: Industry;
    /** The Market's ready automations (names, AI need); missing ones are skipped. */
    packs: Schemas['Extension'][];
    /** A queued selection; everything when null. */
    initial?: Selection | null;
    hasWhatsApp: boolean;
    /** templates.manage. */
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
    const available = guide.packs
        .map((key) => packs.find((x) => x.key === key))
        .filter((x): x is Schemas['Extension'] => x !== undefined);
    const [sel, setSel] = useState<Selection>(() => {
        const all = defaultSelection(guide);
        if (!initial) return all;
        const tq = initial.templates.filter((k) => all.templates.includes(k));
        return tq.length > 0 ? { templates: tq, automations: [] } : all;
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
    const count = sel.templates.length;

    const create = () =>
        start(async () => {
            const r = await createSuggestionsAction(industry, sel, locale);
            if (!r.ok) {
                toast.error(r.message);
                return;
            }
            const { templates, errors } = r.data;
            if (errors.length) {
                toast.warning(
                    t('guide.partial', { errors: errors.join('; ') }),
                );
            }
            toast.success(t('guide.created', { templates }));
            setDone(true);
        });
    const queue = () =>
        start(async () => {
            const r = await saveIndustryAction(industry, sel);
            if (r.ok) toast.success(t('guide.queued'));
            else toast.error(r.message);
        });

    if (compact) {
        return (
            <div
                role="group"
                aria-label={t('guide.templates')}
                className="space-y-2"
                data-testid="sector-guide"
            >
                {guide.templates.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        {t('guide.none')}
                    </p>
                )}
                {guide.templates.map((tpl) => (
                    <Choice
                        key={tpl.key}
                        id={`tpl-${tpl.key}`}
                        checked={sel.templates.includes(tpl.key)}
                        onChange={() => toggle('templates', tpl.key)}
                        title={tpl.title}
                    >
                        <span className="block truncate">
                            {exampleText(tpl)}
                        </span>
                    </Choice>
                ))}
            </div>
        );
    }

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
            <div className="grid gap-4 xl:grid-cols-2">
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
                                title={tpl.title}
                                name={tpl.name}
                                badge={t(`guide.categories.${tpl.category}`)}
                            >
                                <span className="line-clamp-3 whitespace-pre-line">
                                    {exampleText(tpl)}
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
                {available.length > 0 && (
                    <GuideSection
                        icon={Workflow}
                        title={t('guide.automations')}
                        hint={t('guide.automationsHint')}
                    >
                        {available.map((p) => (
                            <Link
                                key={p.key}
                                href={`/market/${p.key}`}
                                data-testid={`guide-pack-${p.key}`}
                                className="flex items-start gap-3 rounded-xl border bg-background/60 p-3 text-sm transition-colors hover:border-primary/40"
                            >
                                <span className="min-w-0 flex-1">
                                    <span className="flex flex-wrap items-center gap-1.5 font-medium">
                                        {p.name}
                                        {p.offer.requires.includes(
                                            'ai-agents',
                                        ) && (
                                            <Badge variant="secondary">
                                                {t('guide.requiresAi')}
                                            </Badge>
                                        )}
                                        {p.installed && (
                                            <Badge variant="outline">
                                                {t('market.installedBadge')}
                                            </Badge>
                                        )}
                                    </span>
                                    <span className="mt-1 block text-xs text-muted-foreground">
                                        {p.summary}
                                    </span>
                                </span>
                                <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
                            </Link>
                        ))}
                    </GuideSection>
                )}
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
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Icon className="size-4 text-primary" /> {title}
                </h2>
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
    name,
    badge,
    children,
}: {
    id: string;
    checked: boolean;
    onChange: () => void;
    title: string;
    /** The template name, shown small next to the title. */
    name?: string;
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
                aria-labelledby={`${id}-title`}
                aria-describedby={`${id}-text`}
                className="mt-0.5"
            />
            <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                    <span id={`${id}-title`}>{title}</span>
                    {name && (
                        <span className="font-mono text-xs font-normal text-muted-foreground">
                            {name}
                        </span>
                    )}
                    {badge && (
                        <Badge variant="secondary" className="font-normal">
                            {badge}
                        </Badge>
                    )}
                    {checked && <Check className="sr-only" />}
                </span>
                <span
                    id={`${id}-text`}
                    className="mt-1 block text-xs text-muted-foreground"
                >
                    {children}
                </span>
            </span>
        </label>
    );
}
