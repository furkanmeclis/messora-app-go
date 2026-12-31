'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
    ArrowUpRight,
    Bot,
    Check,
    Code,
    Globe,
    KeyRound,
    Lock,
    Mail,
    Plug,
    Webhook,
    Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    FEATURE_INTROS,
    learnMoreUrl,
    lockFor,
    plansWith,
    type GatedFeature,
} from '@/lib/feature-gates';
import type { Schemas } from '@/lib/types';
import { OraMono } from '@/components/ora/ora-icon';
import { cn } from '@/lib/utils';
import { loadPlanCatalogAction } from '@/app/(panel)/gate-actions';

const ICONS = {
    code: Code,
    webhook: Webhook,
    bot: Bot,
    key: KeyRound,
    mail: Mail,
    globe: Globe,
    plug: Plug,
    ora: OraMono,
} as const;

type Plans = Schemas['CatalogPlan'][];
/** The built-in extensions' states (/me tenant.plan.extensions). */
type States = Record<string, string> | null | undefined;

/** What a feature does, which plans have it and how to get it. */
function IntroBody({
    feature,
    plans,
    states,
    headingLevel = 'h2',
    onNavigate,
}: {
    feature: GatedFeature;
    states?: States;
    /** null while loading. */
    plans: Plans | null;
    headingLevel?: 'h1' | 'h2';
    onNavigate?: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const Icon = ICONS[FEATURE_INTROS[feature].icon];
    const including = plans ? plansWith(plans, feature, locale) : null;
    // A feature that became a Market extension is installed (or bought,
    // resumed) there; the rest is a plan matter.
    const own = plans?.find((p) => p.current);
    const lock = lockFor(
        feature,
        states,
        !own || own.features[feature] === true,
    );
    const Title = headingLevel === 'h1' ? 'h1' : DialogTitle;
    const Desc = headingLevel === 'h1' ? 'p' : DialogDescription;
    return (
        <div className="space-y-6" data-testid="feature-intro">
            <div className="relative overflow-hidden rounded-2xl bg-linear-to-br from-primary/20 via-primary/5 to-transparent p-6 ring-1 ring-primary/15">
                <div
                    aria-hidden
                    className="absolute -top-10 -right-10 size-40 rounded-full bg-primary/10 blur-2xl"
                />
                <span className="relative flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
                    <Icon className="size-7" />
                    <span className="absolute -right-1.5 -bottom-1.5 flex size-6 items-center justify-center rounded-full border-2 border-card bg-background text-muted-foreground">
                        <Lock className="size-3" />
                    </span>
                </span>
                <Badge variant="secondary" className="relative mt-4 gap-1">
                    <Lock className="size-3" />{' '}
                    {lock.market ? t('gates.market.badge') : t('gates.locked')}
                </Badge>
                <Title className="relative mt-2 text-2xl font-semibold tracking-tight">
                    {t(`gates.${feature}.title`)}
                </Title>
                <Desc className="relative mt-1 text-sm text-muted-foreground">
                    {t(`gates.${feature}.body`)}
                </Desc>
                {lock.market && (
                    <p
                        className="relative mt-3 text-sm font-medium"
                        data-testid="feature-intro-market"
                    >
                        {t(lock.text as MessageKey)}
                    </p>
                )}
            </div>
            <ul className="space-y-2.5">
                {(['b1', 'b2', 'b3'] as const).map((b) => (
                    <li key={b} className="flex items-start gap-3 text-sm">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
                            <Check className="size-3" />
                        </span>
                        {t(`gates.${feature}.${b}`)}
                    </li>
                ))}
            </ul>
            {/* A Market extension the plan includes needs no other plan. */}
            {!(
                lock.market &&
                (including?.length === 0 || own?.features[feature] === true)
            ) && (
                <div className="space-y-2">
                    <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {t('gates.includedIn')}
                    </p>
                    {including === null ? (
                        <div className="flex gap-2">
                            <Skeleton className="h-6 w-20" />
                            <Skeleton className="h-6 w-24" />
                        </div>
                    ) : including.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('gates.notSoldYet')}
                        </p>
                    ) : (
                        <div
                            className="flex flex-wrap gap-2"
                            data-testid="feature-intro-plans"
                        >
                            {including.map((p) => (
                                <Badge key={p.key} variant="outline">
                                    {p.name}
                                </Badge>
                            ))}
                        </div>
                    )}
                </div>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button asChild variant="outline">
                    <a
                        href={learnMoreUrl(feature, locale)}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {t('gates.learnMore')} <ArrowUpRight />
                    </a>
                </Button>
                <Button asChild>
                    <Link
                        href={lock.href}
                        onClick={onNavigate}
                        data-testid="feature-intro-action"
                    >
                        <Sparkles /> {t(lock.label as MessageKey)}
                    </Link>
                </Button>
            </div>
        </div>
    );
}

/** Loads the plan catalogue once while shown. */
function usePlans(active: boolean, initial?: Plans): Plans | null {
    const [plans, setPlans] = useState<Plans | null>(initial ?? null);
    useEffect(() => {
        if (!active || plans) return;
        let live = true;
        loadPlanCatalogAction().then((r) => {
            if (live) setPlans(r.ok ? r.data : []);
        });
        return () => {
            live = false;
        };
    }, [active, plans]);
    return plans;
}

/** The intro of a locked module, opened from the sidebar or a rail. */
export function FeatureIntroDialog({
    feature,
    states,
    open,
    onOpenChange,
}: {
    feature: GatedFeature | null;
    states?: States;
    open: boolean;
    onOpenChange: (o: boolean) => void;
}) {
    const plans = usePlans(open);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                {feature && (
                    <IntroBody
                        feature={feature}
                        plans={plans}
                        states={states}
                        onNavigate={() => onOpenChange(false)}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

/**
 * A locked page opened by its address: the same intro, full page. With
 * children (what the workspace set up before a downgrade) the intro is a
 * banner above them instead.
 */
export function FeatureLockedPage({
    feature,
    plans,
    states,
    children,
}: {
    feature: GatedFeature;
    plans: Plans;
    states?: States;
    children?: React.ReactNode;
}) {
    const t = useT();
    const own = plans.find((p) => p.current);
    const lock = lockFor(
        feature,
        states,
        !own || own.features[feature] === true,
    );
    if (children) {
        return (
            <div className="space-y-6">
                <div
                    className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm"
                    data-testid="feature-locked-banner"
                >
                    <Lock className="size-4 text-primary" />
                    <span className="min-w-0 flex-1">
                        {t(lock.text as MessageKey)}
                    </span>
                    <Button asChild size="sm">
                        <Link href={lock.href}>
                            {t(lock.label as MessageKey)}
                        </Link>
                    </Button>
                </div>
                {children}
            </div>
        );
    }
    return (
        <div
            className={cn(
                'mx-auto max-w-xl rounded-3xl border bg-card p-6 shadow-sm sm:p-8',
            )}
        >
            <IntroBody
                feature={feature}
                plans={plans}
                states={states}
                headingLevel="h1"
            />
        </div>
    );
}
