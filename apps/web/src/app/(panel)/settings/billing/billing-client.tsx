'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    AlertTriangle,
    CalendarX,
    CreditCard,
    FileDown,
    Lock,
    MessageCircle,
    Sparkles,
} from 'lucide-react';
import {
    BillingStatusBadge,
    ProformaPayCard,
    ProformaStatusBadge,
    useMoney,
} from '@/components/billing';
import { useConfirm } from '@/components/confirm';
import { useFormatDate } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { useOrderConsent } from '@/components/order-consent';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useLocale, useT } from '@/i18n/client';
import {
    fromMinor,
    hasTax,
    perThousandMinor,
    taxLabel,
    toMinor,
    withTax,
} from '@/lib/billing';
import { countryName } from '@/lib/countries';
import { formatCredits } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Row, Section } from '../section';
import { PayByCard, SavedCards, useTierRange } from './card-payments';
import { type AppliedCode, CheckoutCode, RedeemCodes } from './codes';
import {
    cancelBillingChangeAction,
    cancelBillingProformaAction,
    cancelSubscriptionAction,
    changeBillingPlanAction,
    createBillingProformaAction,
    previewCodeAction,
    resumeSubscriptionAction,
    saveBillingProfileAction,
} from './actions';

type Overview = Schemas['BillingOverview'];
type Cycle = Schemas['BillingCycle'];

const proformaPdf = (id: string) => `/bff/billing/proformas/${id}/pdf`;
const OPEN_PROFORMAS = 'open-proformas';
const invoicePdf = (id: string) => `/bff/billing/invoices/${id}/pdf`;

export function BillingPage({
    overview: o,
    proformas,
    invoices,
    redemptions,
    canManage,
    isOwner,
    region,
}: {
    overview: Overview;
    proformas: Schemas['Proforma'][];
    invoices: Schemas['Invoice'][];
    redemptions: Schemas['PromoRedemption'][];
    canManage: boolean;
    /** Only an owner ends the subscription. */
    isOwner: boolean;
    /** The company's region: the invoice country. */
    region: string;
}) {
    const t = useT();
    const s = o.subscription;
    // The first invoice details are asked at the top, and stay there after
    // saving instead of jumping to the end of the page.
    const [profileFirst] = useState(!o.profile);
    const configured =
        o.card_payments.enabled ||
        o.seller.bank_accounts.some(
            (b) => (b.currency ?? 'TRY') === o.offer.currency,
        );
    const fmtDate = useFormatDate();
    return (
        <div
            className="grid grid-cols-[minmax(0,1fr)] gap-6"
            data-testid="billing-page"
        >
            <SubscriptionCard
                overview={o}
                canManage={canManage}
                isOwner={isOwner}
            />
            {s.read_only && (
                <Alert variant="destructive" data-testid="billing-read-only">
                    <Lock />
                    <AlertTitle>{t('billing.alert.readOnlyTitle')}</AlertTitle>
                    <AlertDescription>
                        <p>{t('billing.alert.readOnly')}</p>
                        <p>
                            {s.data_deletion_at
                                ? t('billing.alert.readOnlyDeletion', {
                                      date: fmtDate(s.data_deletion_at),
                                  })
                                : t('billing.alert.readOnlyKept')}
                        </p>
                    </AlertDescription>
                </Alert>
            )}
            {!o.offer.available && (
                <Alert data-testid="billing-no-try-rate">
                    <AlertTriangle />
                    <AlertDescription>
                        {t('billing.alert.noTryRate')}
                    </AlertDescription>
                </Alert>
            )}
            {o.offer.available && !configured && (
                <Alert>
                    <AlertTriangle />
                    <AlertDescription>
                        {t('billing.alert.notConfigured')}
                    </AlertDescription>
                </Alert>
            )}
            {profileFirst && canManage && (
                <ProfileForm
                    profile={o.profile ?? null}
                    canManage={canManage}
                    region={region}
                    prominent={!o.profile}
                />
            )}
            <Section
                id={OPEN_PROFORMAS}
                title={t('billing.proforma.open')}
                description={t('billing.proforma.what')}
            >
                {o.open_proformas.length === 0 ? (
                    <p
                        className="text-sm text-muted-foreground"
                        data-testid="no-open-proformas"
                    >
                        {t('billing.proforma.none')}
                    </p>
                ) : (
                    <div className="grid gap-4">
                        {o.open_proformas.map((f) => (
                            <ProformaPayCard
                                key={f.id}
                                proforma={f}
                                pdfHref={proformaPdf(f.id)}
                                actions={
                                    canManage && (
                                        <>
                                            {o.card_payments.enabled && (
                                                <PayByCard proforma={f} />
                                            )}
                                            {!f.renewal &&
                                                Number(f.paid) === 0 && (
                                                    <CancelProforma
                                                        proforma={f}
                                                    />
                                                )}
                                        </>
                                    )
                                }
                            />
                        ))}
                    </div>
                )}
            </Section>
            <Balances overview={o} />
            {(o.card_payments.enabled || o.cards.length > 0) && (
                <SavedCards overview={o} canManage={canManage} />
            )}
            {canManage && <PlanChooser overview={o} />}
            {canManage && <Purchases overview={o} />}
            <RedeemCodes redemptions={redemptions} canManage={canManage} />
            <Documents proformas={proformas} invoices={invoices} />
            {o.profile && !(profileFirst && canManage) && (
                <ProfileForm
                    profile={o.profile}
                    canManage={canManage}
                    region={region}
                />
            )}
        </div>
    );
}

/** Brings the open proformas into view: where a new one is paid. */
function showOpenProformas() {
    document
        .getElementById(OPEN_PROFORMAS)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function SubscriptionCard({
    overview: o,
    canManage,
    isOwner,
}: {
    overview: Overview;
    canManage: boolean;
    isOwner: boolean;
}) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    const locale = useLocale();
    const router = useRouter();
    const [pending, start] = useTransition();
    const s = o.subscription;
    const name = (key: string | null | undefined) => {
        const p = o.offer.plans.find((x) => x.key === key);
        if (!p) return key ?? t('billing.plan.none');
        return locale === 'tr' ? p.name_tr : p.name_en;
    };
    const planName =
        (locale === 'tr' ? s.plan_name_tr : s.plan_name_en) || name(s.plan_key);
    const tierRange = useTierRange();
    return (
        <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border bg-linear-to-br from-primary/10 to-transparent p-5">
            <div className="flex min-w-0 items-start gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                    <CreditCard className="size-6" />
                </span>
                <div className="grid min-w-0 gap-1">
                    <span className="text-xs text-muted-foreground">
                        {t('billing.plan.current')}
                    </span>
                    <h2
                        className="text-xl font-semibold tracking-tight"
                        data-testid="billing-plan"
                        data-plan={s.plan_key ?? ''}
                    >
                        {planName}
                        {s.price && (
                            <span className="ml-2 text-base font-normal text-muted-foreground">
                                {t(
                                    !hasTax(o.offer.tax)
                                        ? 'billing.plan.priceUntaxed'
                                        : o.offer.tax.included
                                          ? 'billing.plan.priceIncluded'
                                          : 'billing.plan.price',
                                    {
                                        price: money(s.price, s.currency),
                                        tax: taxLabel(o.offer.tax.name, locale),
                                        per: t(
                                            `billing.per.${s.billing_cycle}`,
                                        ),
                                    },
                                )}
                            </span>
                        )}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                        <BillingStatusBadge status={s.status} />
                        <Badge variant="outline">
                            {t(`billing.cycle.${s.billing_cycle}`)}
                        </Badge>
                        {s.status === 'trial' && s.trial_ends_at && (
                            <span className="text-muted-foreground">
                                {t('billing.plan.trialUntil', {
                                    date: fmtDate(s.trial_ends_at),
                                })}
                            </span>
                        )}
                        {s.status === 'past_due' && s.grace_ends_at && (
                            <span className="text-warning">
                                {t('billing.plan.graceUntil', {
                                    date: fmtDate(s.grace_ends_at),
                                })}
                            </span>
                        )}
                    </div>
                    {s.contact_tier && (
                        <p
                            className="text-sm"
                            data-testid="billing-contact-tier"
                            data-tier={s.contact_tier.key}
                        >
                            {t('cards.tier.current', {
                                range: tierRange(s.contact_tier),
                            })}
                        </p>
                    )}
                    <p className="text-sm text-muted-foreground">
                        {s.period_start && s.period_end
                            ? t('billing.plan.period', {
                                  start: fmtDate(s.period_start),
                                  end: fmtDate(s.period_end),
                              })
                            : t('billing.plan.noPeriod')}
                        {s.next_renewal_at &&
                            ' · ' +
                                t('billing.plan.nextRenewal', {
                                    date: fmtDate(s.next_renewal_at),
                                })}
                    </p>
                    {s.end_dates && (
                        <EndSubscription
                            subscription={s}
                            canManage={canManage}
                            isOwner={isOwner}
                        />
                    )}
                    {(s.pending_plan_key || s.pending_cycle) && (
                        <div
                            className="flex flex-wrap items-center gap-2 text-sm"
                            data-testid="billing-pending"
                        >
                            {t('billing.plan.pending', {
                                date: fmtDate(
                                    s.period_end ?? s.next_renewal_at,
                                ),
                                plan: name(s.pending_plan_key ?? s.plan_key),
                                cycle: t(
                                    `billing.cycle.${s.pending_cycle ?? s.billing_cycle}`,
                                ),
                            })}
                            {canManage && (
                                <Button
                                    size="xs"
                                    variant="outline"
                                    disabled={pending}
                                    onClick={() =>
                                        start(async () => {
                                            if (
                                                notify(
                                                    await cancelBillingChangeAction(),
                                                )
                                            ) {
                                                router.refresh();
                                            }
                                        })
                                    }
                                >
                                    {t('billing.plan.pendingCancel')}
                                </Button>
                            )}
                        </div>
                    )}
                </div>
            </div>
            <dl className="grid gap-1 text-sm sm:text-right">
                <dt className="text-xs text-muted-foreground">
                    {t('billing.plan.accountCredit')}
                </dt>
                <dd className="font-semibold" data-testid="account-credit">
                    {money(
                        s.currency === 'TRY'
                            ? s.account_credit_try
                            : s.account_credit,
                        s.currency,
                    )}
                </dd>
                {s.currency === 'USD' && Number(s.account_credit_try) > 0 && (
                    <>
                        <dt className="mt-2 text-xs text-muted-foreground">
                            {t('billing.plan.accountCreditTry')}
                        </dt>
                        <dd data-testid="account-credit-try">
                            {money(s.account_credit_try, 'TRY')}
                        </dd>
                    </>
                )}
                {s.currency === 'TRY' && Number(s.account_credit) > 0 && (
                    <>
                        <dt className="mt-2 text-xs text-muted-foreground">
                            {t('billing.plan.accountCreditUsd')}
                        </dt>
                        <dd data-testid="account-credit-usd">
                            {money(s.account_credit, 'USD')}
                        </dd>
                    </>
                )}
                <dt className="mt-2 text-xs text-muted-foreground">
                    {t('billing.plan.code')}
                </dt>
                <dd className="font-mono">{s.code}</dd>
            </dl>
        </section>
    );
}

/**
 * Ending the subscription: what happens and when, before it is confirmed;
 * then until when everything works, and the way back.
 */
function EndSubscription({
    subscription: s,
    canManage,
    isOwner,
}: {
    subscription: Overview['subscription'];
    canManage: boolean;
    isOwner: boolean;
}) {
    const t = useT();
    const fmtDate = useFormatDate();
    const router = useRouter();
    const ask = useConfirm();
    const [pending, start] = useTransition();
    const d = s.end_dates;
    if (!d) return null;
    const end = fmtDate(d.ends_at);
    const readOnly = fmtDate(d.read_only_at);
    const grace = d.ends_at !== d.read_only_at;
    const dates = t(grace ? 'billing.end.datesGrace' : 'billing.end.dates', {
        end,
        readOnly,
    });
    const run = (action: typeof cancelSubscriptionAction) =>
        start(async () => {
            if (notify(await action())) router.refresh();
        });

    if (s.cancel_requested_at)
        return (
            <div
                className="mt-1 grid max-w-2xl gap-2 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm"
                data-testid="subscription-ending"
            >
                <p className="flex items-start gap-2 font-medium">
                    <CalendarX
                        className="mt-0.5 size-4 shrink-0 text-warning"
                        aria-hidden
                    />
                    {t('billing.end.ending', { end })}
                </p>
                <p className="text-muted-foreground">
                    {dates} {t('billing.end.data')}
                </p>
                {isOwner && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="justify-self-start"
                        disabled={pending}
                        onClick={() => run(resumeSubscriptionAction)}
                        data-testid="subscription-resume"
                    >
                        {t('billing.end.undo')}
                    </Button>
                )}
            </div>
        );
    if (!canManage && !isOwner) return null;
    return (
        <div className="grid max-w-2xl justify-items-start gap-2">
            {s.status === 'trial' && (
                <p className="text-xs text-muted-foreground">
                    {t('billing.plan.stopTrial')}
                </p>
            )}
            {isOwner ? (
                <Button
                    size="sm"
                    variant="ghost"
                    className="-ml-2.5 text-muted-foreground"
                    disabled={pending}
                    data-testid="subscription-cancel"
                    onClick={async () => {
                        const ok = await ask({
                            title: t('billing.end.title'),
                            description: (
                                <span
                                    className="grid gap-2"
                                    data-testid="subscription-cancel-facts"
                                >
                                    <span>
                                        {t('billing.end.until', { end })}
                                    </span>
                                    <span>{dates}</span>
                                    <span>{t('billing.end.data')}</span>
                                    <span>{t('billing.end.back')}</span>
                                </span>
                            ),
                            confirmLabel: t('billing.end.button'),
                            cancelLabel: t('billing.end.keep'),
                            destructive: true,
                        });
                        if (ok) run(cancelSubscriptionAction);
                    }}
                >
                    {t('billing.end.button')}
                </Button>
            ) : (
                <p className="text-xs text-muted-foreground">
                    {t('billing.end.ownerOnly')}
                </p>
            )}
        </div>
    );
}

function Balances({ overview: o }: { overview: Overview }) {
    const t = useT();
    const locale = useLocale();
    const fmtDate = useFormatDate();
    const ai = o.ai_credits;
    return (
        <Section title={t('billing.balances.title')}>
            <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border p-4" data-testid="ai-balance">
                    <div className="mb-1 flex items-center gap-2 text-sm font-medium">
                        <Sparkles className="size-4 text-primary" />
                        {t('billing.balances.ai')}
                    </div>
                    <div className="text-2xl font-semibold">
                        {ai.unlimited
                            ? t('billing.balances.aiUnlimited')
                            : formatCredits(ai.remaining, locale)}
                    </div>
                    {!ai.unlimited && (
                        <p className="text-sm text-muted-foreground">
                            {t('billing.balances.aiLeft', {
                                remaining: formatCredits(ai.remaining, locale),
                                granted: formatCredits(ai.granted, locale),
                            })}
                        </p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                        {t('billing.balances.aiResets', {
                            date: fmtDate(ai.resets_at),
                        })}
                    </p>
                </div>
                <div className="rounded-xl border p-4" data-testid="meta-fees">
                    <div className="mb-1 flex items-center gap-2 text-sm font-medium">
                        <MessageCircle className="size-4 text-primary" />
                        {t('billing.balances.metaFees')}
                    </div>
                    <p className="text-sm text-muted-foreground">
                        {t('billing.balances.metaFeesHint')}
                    </p>
                </div>
            </div>
        </Section>
    );
}

function PlanChooser({ overview: o }: { overview: Overview }) {
    const t = useT();
    const money = useMoney();
    const router = useRouter();
    const [cycle, setCycle] = useState<Cycle>(o.subscription.billing_cycle);
    const [pending, start] = useTransition();
    const [result, setResult] = useState<string | null>(null);
    const order = useOrderConsent();
    const tax = o.offer.tax;
    const locale = useLocale();
    const tr = locale === 'tr';
    const tierRange = useTierRange();
    const [tiers, setTiers] = useState<Record<string, string>>(() =>
        Object.fromEntries(
            o.offer.plans
                .filter((p) => p.contact_tiers.length > 0)
                .map((p) => [
                    p.key,
                    p.current && o.subscription.contact_tier
                        ? o.subscription.contact_tier.key
                        : (p.contact_tiers[0]?.key ?? ''),
                ]),
        ),
    );
    // Without a paid period (trial, read-only) the current plan is bought
    // like any other, and a discount code applies to the new period.
    const paid =
        o.subscription.period_end !== null &&
        (o.subscription.status === 'active' ||
            o.subscription.status === 'past_due');
    const [promo, setPromo] = useState<AppliedCode | null>(null);
    const quoteCode = (code: string) =>
        previewCodeAction({
            code,
            billing_cycle: cycle,
            plans: o.offer.plans
                .filter((p) => !p.custom_pricing)
                .map((p) => ({
                    plan_key: p.key,
                    ...(tiers[p.key] ? { contact_tier: tiers[p.key] } : {}),
                })),
        });
    // A new cycle or tier asks for the applied code's quotes again.
    const quoted = useRef(`${cycle}|${JSON.stringify(tiers)}`);
    useEffect(() => {
        const key = `${cycle}|${JSON.stringify(tiers)}`;
        if (!promo || quoted.current === key) return;
        quoted.current = key;
        void quoteCode(promo.code).then((r) => {
            if (r.ok) setPromo({ code: r.data.code, preview: r.data });
            else setPromo(null);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cycle, tiers, promo]);
    const taxed = (price: string) =>
        tax.included || !hasTax(tax)
            ? money(price, o.offer.currency)
            : t('billing.choose.net', {
                  price: money(price, o.offer.currency),
                  tax: taxLabel(tax.name, locale),
              });
    const quoteOf = (key: string) =>
        promo?.preview.quotes.find((q) => q.plan_key === key);
    const choose = (key: string) =>
        start(async () => {
            const q = quoteOf(key);
            const plan = {
                plan_key: key,
                billing_cycle: cycle,
                ...(tiers[key] ? { contact_tier: tiers[key] } : {}),
                ...(promo && q?.applicable
                    ? { discount_code: promo.code }
                    : {}),
            };
            const consent = await order([{ plan }]);
            if (!consent) return;
            const r = await changeBillingPlanAction({ ...plan, ...consent });
            if (!notify(r)) return;
            const f = r.data.proforma;
            setResult(
                r.data.effect === 'proforma' && f
                    ? t('billing.choose.proforma', {
                          number: f.number,
                          total: money(f.total, f.currency),
                      })
                    : t('billing.choose.scheduled'),
            );
            router.refresh();
            if (f) showOpenProformas();
        });
    return (
        <Section
            id="plans"
            title={t('billing.choose.title')}
            description={
                <>
                    {t('billing.choose.description')}{' '}
                    <Link href="/settings/plan#compare" className="underline">
                        {t('billing.choose.compare')}
                    </Link>
                </>
            }
        >
            <div className="flex flex-wrap items-center gap-3">
                <Segmented<Cycle>
                    value={cycle}
                    onValueChange={setCycle}
                    aria-label={t('billing.choose.title')}
                    options={[
                        { value: 'monthly', label: t('billing.cycle.monthly') },
                        { value: 'yearly', label: t('billing.cycle.yearly') },
                    ]}
                />
                <span className="text-sm text-muted-foreground">
                    {t('billing.choose.yearlyHint')}
                </span>
            </div>
            {paid ? (
                <p className="text-sm text-muted-foreground">
                    {t('codes.checkout.paidPeriod')}
                </p>
            ) : (
                <CheckoutCode
                    applied={promo}
                    onApplied={(a) => {
                        quoted.current = `${cycle}|${JSON.stringify(tiers)}`;
                        setPromo(a);
                    }}
                    quote={quoteCode}
                />
            )}
            {result && (
                <p
                    className="rounded-lg bg-accent/50 px-3 py-2 text-sm"
                    data-testid="plan-change-result"
                >
                    {result}
                </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {o.offer.plans.map((p) => {
                    const tier = p.contact_tiers.find(
                        (x) => x.key === tiers[p.key],
                    );
                    const base = cycle === 'yearly' ? p.yearly : p.monthly;
                    const tierPrice = tier
                        ? cycle === 'yearly'
                            ? tier.yearly_price
                            : tier.monthly_price
                        : '0.00';
                    const price = base
                        ? fromMinor(
                              (toMinor(base) ?? 0) + (toMinor(tierPrice) ?? 0),
                          )
                        : null;
                    const q = paid ? undefined : quoteOf(p.key);
                    const discounted = q?.applicable ? q : undefined;
                    const gross = discounted
                        ? { total: discounted.total }
                        : price
                          ? withTax(price, tax)
                          : null;
                    const current =
                        paid &&
                        p.current &&
                        cycle === o.subscription.billing_cycle &&
                        (!tier ||
                            tier.key === o.subscription.contact_tier?.key);
                    const trying =
                        o.subscription.status === 'trial' && p.current;
                    const planned =
                        !!(
                            o.subscription.pending_plan_key ||
                            o.subscription.pending_cycle
                        ) &&
                        p.key ===
                            (o.subscription.pending_plan_key ??
                                o.subscription.plan_key) &&
                        cycle ===
                            (o.subscription.pending_cycle ??
                                o.subscription.billing_cycle);
                    return (
                        <div
                            key={p.key}
                            className={cn(
                                'flex flex-col gap-2 rounded-xl border p-4',
                                current && 'border-primary ring-1 ring-primary',
                            )}
                            data-testid="billing-plan-option"
                            data-plan={p.key}
                        >
                            <div className="flex flex-wrap items-center gap-2 font-semibold">
                                {tr ? p.name_tr : p.name_en}
                                {trying && (
                                    <Badge variant="outline">
                                        {t('billing.choose.trying')}
                                    </Badge>
                                )}
                            </div>
                            {p.contact_tiers.length > 0 && (
                                <div className="grid gap-1 text-xs text-muted-foreground">
                                    {t('cards.tier.label')}
                                    <Select
                                        value={tiers[p.key]}
                                        onValueChange={(v) =>
                                            setTiers((cur) => ({
                                                ...cur,
                                                [p.key]: v,
                                            }))
                                        }
                                    >
                                        <SelectTrigger
                                            className="h-8"
                                            data-testid="contact-tier"
                                            aria-label={t('cards.tier.label')}
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {p.contact_tiers.map((x) => (
                                                <SelectItem
                                                    key={x.key}
                                                    value={x.key}
                                                >
                                                    {tierRange(x)}
                                                    {Number(
                                                        cycle === 'yearly'
                                                            ? x.yearly_price
                                                            : x.monthly_price,
                                                    ) > 0
                                                        ? ' · ' +
                                                          t(
                                                              'cards.tier.extra',
                                                              {
                                                                  price: money(
                                                                      cycle ===
                                                                          'yearly'
                                                                          ? x.yearly_price
                                                                          : x.monthly_price,
                                                                      o.offer
                                                                          .currency,
                                                                  ),
                                                              },
                                                          )
                                                        : ''}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                            {p.custom_pricing || !price ? (
                                <p className="text-sm text-muted-foreground">
                                    {t('billing.choose.custom')}
                                </p>
                            ) : (
                                <>
                                    <div
                                        className="text-lg font-semibold"
                                        data-testid="plan-price"
                                    >
                                        {taxed(
                                            discounted
                                                ? tax.included
                                                    ? discounted.total
                                                    : discounted.net
                                                : price,
                                        )}
                                        <span className="text-sm font-normal text-muted-foreground">
                                            {' / '}
                                            {t(`billing.per.${cycle}`)}
                                        </span>
                                    </div>
                                    {discounted && (
                                        <div
                                            className="text-xs text-muted-foreground"
                                            data-testid="plan-price-before"
                                        >
                                            <s>
                                                {money(price, o.offer.currency)}
                                            </s>
                                        </div>
                                    )}
                                    {promo && q && !q.applicable && (
                                        <div className="text-xs text-muted-foreground">
                                            {t('codes.checkout.notForPlan')}
                                        </div>
                                    )}
                                    {gross && hasTax(tax) && (
                                        <div className="text-xs text-muted-foreground">
                                            {tax.included
                                                ? t('billing.choose.included', {
                                                      tax: taxLabel(
                                                          tax.name,
                                                          locale,
                                                      ),
                                                  })
                                                : t('billing.choose.gross', {
                                                      price: money(
                                                          gross.total,
                                                          o.offer.currency,
                                                      ),
                                                      tax: taxLabel(
                                                          tax.name,
                                                          locale,
                                                      ),
                                                  })}
                                        </div>
                                    )}
                                </>
                            )}
                            <div className="mt-auto pt-2">
                                {current ? (
                                    <Badge variant="outline">
                                        {t('billing.choose.current')}
                                    </Badge>
                                ) : planned ? (
                                    <Badge variant="outline">
                                        {t('billing.choose.planned')}
                                    </Badge>
                                ) : (
                                    !p.custom_pricing &&
                                    price && (
                                        <Button
                                            size="sm"
                                            disabled={pending}
                                            onClick={() => choose(p.key)}
                                            aria-label={`${t('billing.choose.select')}: ${locale === 'tr' ? p.name_tr : p.name_en}`}
                                            data-testid="choose-plan"
                                        >
                                            {t('billing.choose.select')}
                                        </Button>
                                    )
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </Section>
    );
}

function Purchases({ overview: o }: { overview: Overview }) {
    const t = useT();
    const locale = useLocale();
    const money = useMoney();
    const router = useRouter();
    const [pending, start] = useTransition();
    const tax = o.offer.tax;
    const order = useOrderConsent();
    const buy = (pack: string) =>
        start(async () => {
            const consent = await order([{ pack_key: pack }]);
            if (!consent) return;
            const r = await createBillingProformaAction({
                kind: 'ai_credits',
                pack_key: pack,
                ...consent,
            });
            if (
                notify({
                    ...r,
                    ...(r.ok
                        ? {
                              message: t('billing.buy.created', {
                                  number: r.data.number,
                              }),
                          }
                        : {}),
                })
            ) {
                router.refresh();
                showOpenProformas();
            }
        });
    const taxed = (price: string) =>
        tax.included || !hasTax(tax)
            ? money(price, o.offer.currency)
            : t('billing.choose.net', {
                  price: money(price, o.offer.currency),
                  tax: taxLabel(tax.name, locale),
              });
    const total = (price: string) =>
        tax.included
            ? t('billing.choose.included', { tax: taxLabel(tax.name, locale) })
            : t('billing.choose.gross', {
                  price: money(
                      withTax(price, tax)?.total ?? 0,
                      o.offer.currency,
                  ),
                  tax: taxLabel(tax.name, locale),
              });
    const packs = o.offer.ai_credit_packs;
    if (packs.length === 0) return null;
    // The price of a thousand credits in minor units; the lowest one is the
    // best value.
    const unit = (p: (typeof packs)[number]) =>
        perThousandMinor(p.price, p.credits);
    const best = Math.min(...packs.map(unit));
    const differs = packs.some((p) => unit(p) > best * 1.001);
    return (
        <Section title={t('billing.buy.packs')}>
            <p className="text-sm text-muted-foreground">
                {t('billing.buy.hint')}
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {packs.map((p) => {
                    const cheapest = differs && unit(p) <= best * 1.001;
                    return (
                        <div
                            key={p.key}
                            className={cn(
                                'relative flex flex-col gap-4 rounded-xl border p-5',
                                cheapest && 'border-primary bg-primary/5',
                            )}
                            data-testid="ai-pack"
                            data-pack={p.key}
                        >
                            {cheapest && (
                                <Badge className="absolute top-4 right-4">
                                    {t('billing.buy.best')}
                                </Badge>
                            )}
                            <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <Sparkles className="size-5" />
                            </span>
                            <div>
                                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                                    {formatCredits(p.credits, locale)}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                    {t('billing.buy.unit')}
                                </p>
                            </div>
                            <div className="mt-auto space-y-0.5">
                                <p className="text-lg font-semibold tabular-nums">
                                    {taxed(p.price)}
                                </p>
                                {hasTax(tax) && (
                                    <p className="text-xs text-muted-foreground">
                                        {total(p.price)}
                                    </p>
                                )}
                                <p className="text-xs text-muted-foreground">
                                    {t('billing.buy.perThousand', {
                                        price: taxed(
                                            fromMinor(Math.round(unit(p))),
                                        ),
                                    })}
                                </p>
                            </div>
                            <Button
                                variant={cheapest ? 'default' : 'outline'}
                                disabled={pending}
                                aria-label={`${t('billing.buy.buy')}: ${t('billing.buy.credits', { credits: formatCredits(p.credits, locale) })}`}
                                onClick={() => buy(p.key)}
                            >
                                {t('billing.buy.buy')}
                            </Button>
                        </div>
                    );
                })}
            </div>
        </Section>
    );
}

function CancelProforma({ proforma: f }: { proforma: Schemas['Proforma'] }) {
    const t = useT();
    const ask = useConfirm();
    const router = useRouter();
    const [pending, start] = useTransition();
    return (
        <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={async () => {
                if (
                    !(await ask({
                        title: t('billing.proforma.cancelConfirm', {
                            number: f.number,
                        }),
                        destructive: true,
                    }))
                ) {
                    return;
                }
                start(async () => {
                    if (notify(await cancelBillingProformaAction(f.id))) {
                        router.refresh();
                    }
                });
            }}
        >
            {t('billing.proforma.cancel')}
        </Button>
    );
}

function Documents({
    proformas,
    invoices,
}: {
    proformas: Schemas['Proforma'][];
    invoices: Schemas['Invoice'][];
}) {
    const t = useT();
    const money = useMoney();
    const fmtDate = useFormatDate();
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 2xl:grid-cols-2">
            <Section title={t('billing.docs.proformas')}>
                {proformas.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('billing.docs.noProformas')}
                    </p>
                ) : (
                    <Table data-testid="proformas-table">
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('billing.docs.document')}
                                </TableHead>
                                <TableHead>{t('billing.docs.total')}</TableHead>
                                <TableHead>
                                    {t('billing.docs.status')}
                                </TableHead>
                                <TableHead />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {proformas.map((f) => (
                                <TableRow key={f.id}>
                                    <TableCell>
                                        <div className="font-medium">
                                            {f.number}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {t(
                                                `billing.proforma.kind.${f.kind}`,
                                            )}{' '}
                                            · {fmtDate(f.created_at)}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        {money(f.total, f.currency)}
                                    </TableCell>
                                    <TableCell>
                                        <ProformaStatusBadge
                                            status={f.status}
                                        />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            asChild
                                            size="icon-xs"
                                            variant="ghost"
                                        >
                                            <a
                                                href={proformaPdf(f.id)}
                                                download
                                                aria-label={t(
                                                    'billing.docs.download',
                                                )}
                                            >
                                                <FileDown />
                                            </a>
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Section>
            <Section
                title={t('billing.docs.invoices')}
                description={t('billing.docs.invoicesHint')}
            >
                {invoices.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('billing.docs.noInvoices')}
                    </p>
                ) : (
                    <Table data-testid="invoices-table">
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('billing.docs.document')}
                                </TableHead>
                                <TableHead>{t('billing.docs.total')}</TableHead>
                                <TableHead>
                                    {t('billing.docs.status')}
                                </TableHead>
                                <TableHead />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {invoices.map((i) => (
                                <TableRow
                                    key={i.id}
                                    data-testid="invoice-row"
                                    data-status={i.status}
                                >
                                    <TableCell>
                                        <div className="font-medium">
                                            {i.official_number
                                                ? t('billing.docs.official', {
                                                      number: i.official_number,
                                                  })
                                                : i.proforma_number}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {i.proforma_number} ·{' '}
                                            {fmtDate(
                                                i.issued_on ?? i.created_at,
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        {money(i.total, i.currency)}
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="outline">
                                            {t(
                                                `billing.docs.invoiceState.${i.status}`,
                                            )}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {i.has_pdf && (
                                            <Button
                                                asChild
                                                size="icon-xs"
                                                variant="ghost"
                                            >
                                                <a
                                                    href={invoicePdf(i.id)}
                                                    download
                                                    aria-label={t(
                                                        'billing.docs.download',
                                                    )}
                                                >
                                                    <FileDown />
                                                </a>
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Section>
        </div>
    );
}

function ProfileForm({
    profile,
    canManage,
    region,
    prominent,
}: {
    profile: Schemas['BillingProfile'] | null;
    canManage: boolean;
    region: string;
    prominent?: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const locale = useLocale();
    const initial = {
        // The invoice country is the company's region (Settings › Language
        // and time); a stored profile from before a region change follows it.
        country: region,
        kind: (profile?.kind ?? 'company') as 'company' | 'individual',
        title: profile?.title ?? '',
        tax_office: profile?.tax_office ?? '',
        tax_number: profile?.tax_number ?? '',
        address: profile?.address ?? '',
        city: profile?.city ?? '',
        email: profile?.email ?? '',
        phone: profile?.phone ?? '',
    };
    const [v, setV] = useState(initial);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const dirty = JSON.stringify(v) !== JSON.stringify(initial);
    const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
        setV({ ...v, [k]: e.target.value });
    const save = () =>
        start(async () => {
            const r = await saveBillingProfileAction({
                kind: v.kind,
                country: v.country,
                title: v.title.trim(),
                tax_office:
                    (v.country === 'TR' && v.tax_office.trim()) || undefined,
                tax_number: v.tax_number.trim(),
                address: v.address.trim(),
                city: v.city.trim() || undefined,
                email: v.email.trim(),
                phone: v.phone.trim() || undefined,
            });
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) router.refresh();
        });
    const field = (
        k: keyof typeof v,
        label: string,
        props: React.ComponentProps<typeof Input> = {},
    ) => (
        <Row label={label} htmlFor={`bp-${k}`} hint={errors[k]}>
            <Input
                id={`bp-${k}`}
                name={k}
                value={v[k]}
                onChange={set(k)}
                disabled={!canManage}
                aria-invalid={!!errors[k]}
                {...props}
            />
        </Row>
    );
    const company = v.kind === 'company';
    const turkish = v.country === 'TR';
    return (
        <Section
            title={t('billing.profile.title')}
            description={
                prominent
                    ? t('billing.alert.profile')
                    : t('billing.profile.description')
            }
            className={cn(prominent && 'border-primary ring-1 ring-primary/40')}
            dirty={dirty}
            saving={pending}
            onSave={save}
            onReset={() => setV(initial)}
            readOnly={!canManage}
        >
            <div data-testid="billing-profile" className="grid gap-4">
                <Row label={t('billing.profile.kind')}>
                    <Segmented<'company' | 'individual'>
                        aria-label={t('billing.profile.kind')}
                        value={v.kind}
                        onValueChange={(kind) => setV({ ...v, kind })}
                        disabled={!canManage}
                        options={[
                            {
                                value: 'company',
                                label: t('billing.profile.company'),
                            },
                            {
                                value: 'individual',
                                label: t('billing.profile.individual'),
                            },
                        ]}
                    />
                </Row>
                <Row
                    label={t('billing.profile.country')}
                    htmlFor="bp-country"
                    hint={
                        errors.country ?? (
                            <>
                                {t('billing.profile.countryHint')}{' '}
                                <Link
                                    href="/settings#region"
                                    className="font-medium text-primary underline underline-offset-2"
                                >
                                    {t('billing.profile.countryChange')}
                                </Link>
                            </>
                        )
                    }
                >
                    <Input
                        id="bp-country"
                        value={countryName(v.country, locale)}
                        readOnly
                        className="text-muted-foreground"
                    />
                </Row>
                <div className="grid gap-4 md:grid-cols-2">
                    {field(
                        'title',
                        company
                            ? t('billing.profile.companyTitle')
                            : t('billing.profile.fullName'),
                    )}
                    {company &&
                        turkish &&
                        field('tax_office', t('billing.profile.taxOffice'))}
                    {field(
                        'tax_number',
                        !turkish
                            ? t('billing.profile.taxNumber')
                            : company
                              ? t('billing.profile.vkn')
                              : t('billing.profile.tckn'),
                        turkish
                            ? {
                                  inputMode: 'numeric',
                                  maxLength: company ? 10 : 11,
                              }
                            : { maxLength: 40 },
                    )}
                    {field('city', t('billing.profile.city'))}
                </div>
                {field('address', t('billing.profile.address'))}
                <div className="grid gap-4 md:grid-cols-2">
                    {field('email', t('billing.profile.email'), {
                        type: 'email',
                    })}
                    {field('phone', t('billing.profile.phone'), {
                        type: 'tel',
                    })}
                </div>
                <p className="text-xs text-muted-foreground">
                    {t('billing.profile.emailHint')}
                </p>
            </div>
        </Section>
    );
}
