'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard, ShieldCheck, Star, Trash2 } from 'lucide-react';
import { useMoney } from '@/components/billing';
import { useOpenFromQuery } from '@/hooks/use-open-from-query';
import { BILLING_PAGE } from '@/lib/billing';
import { isBillingPage } from '@/lib/paytr';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { useOrderConsent } from '@/components/order-consent';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import type { ActionResult, Schemas } from '@/lib/types';
import { Section } from '../section';
import {
    cardCheckoutAction,
    deleteCardAction,
    setAutoRenewAction,
    setDefaultCardAction,
} from './actions';

/*
 * Card payments: "Pay by card" opens PayTR's secure page in
 * a dialog (the billing pages' CSP allows that one frame), saved cards and
 * automatic renewal.
 */

export function PayByCard({ proforma: f }: { proforma: Schemas['Proforma'] }) {
    const t = useT();
    const money = useMoney();
    const locale = useLocale();
    const [open, setOpen] = useState(false);
    const order = useOrderConsent();
    // Back from the full page load below: the window opens again.
    useOpenFromQuery(setOpen, `pay-${f.id}`);
    const [store, setStore] = useState(true);
    const [frame, setFrame] = useState<Schemas['CardCheckout'] | null>(null);
    const [pending, start] = useTransition();
    const go = () =>
        start(async () => {
            const consent = await order([{ proforma_id: f.id }]);
            if (!consent) return;
            const r = await cardCheckoutAction(f.id, {
                ...consent,
                store_card: store,
                lang: locale === 'tr' ? 'tr' : 'en',
            });
            if (notify(r)) setFrame(r.data);
        });
    return (
        <>
            <Button
                size="sm"
                onClick={() => {
                    // Only a document loaded on the billing pages may frame
                    // the payment page (lib/csp.ts); reached by a link
                    // inside the panel, the page is loaded once more first.
                    if (!loadedOnBillingPage()) {
                        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load is the point
                        window.location.assign(`${BILLING_PAGE}?pay-${f.id}=1`);
                        return;
                    }
                    setFrame(null);
                    setOpen(true);
                }}
                data-testid="pay-by-card"
            >
                <CreditCard />
                {t('cards.pay.button')}
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className={frame ? 'sm:max-w-2xl' : ''}>
                    <DialogHeader>
                        <DialogTitle>{t('cards.pay.title')}</DialogTitle>
                        <DialogDescription>
                            {t('cards.pay.description')}
                        </DialogDescription>
                    </DialogHeader>
                    {frame ? (
                        <div className="grid gap-2">
                            {frame.test_mode && (
                                <Badge variant="outline">
                                    {t('cards.pay.test')}
                                </Badge>
                            )}
                            <iframe
                                src={frame.iframe_url}
                                title={t('cards.pay.frameTitle')}
                                className="h-[560px] w-full rounded-lg border"
                                data-testid="paytr-frame"
                            />
                        </div>
                    ) : (
                        <div className="grid gap-4">
                            <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2">
                                <span className="text-sm text-muted-foreground">
                                    {t('cards.pay.amount')}
                                </span>
                                <span className="text-lg font-semibold">
                                    {money(f.due, f.currency)}
                                </span>
                            </div>
                            <div className="flex items-start gap-3">
                                <Checkbox
                                    id={`store-${f.id}`}
                                    checked={store}
                                    onCheckedChange={(v) =>
                                        setStore(v === true)
                                    }
                                    data-testid="store-card"
                                />
                                <div className="grid gap-1">
                                    <Label htmlFor={`store-${f.id}`}>
                                        {t('cards.pay.store')}
                                    </Label>
                                    <p className="text-xs text-muted-foreground">
                                        {t('cards.pay.storeHint')}
                                    </p>
                                </div>
                            </div>
                            <Button
                                onClick={go}
                                disabled={pending}
                                data-testid="card-continue"
                            >
                                <ShieldCheck />
                                {pending
                                    ? t('cards.pay.opening')
                                    : t('cards.pay.continue')}
                            </Button>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}

/** Whether the browser loaded its document on a billing page. */
function loadedOnBillingPage(): boolean {
    const nav = performance.getEntriesByType('navigation')[0];
    return !nav || isBillingPage(new URL(nav.name).pathname);
}

export function SavedCards({
    overview: o,
    canManage,
}: {
    overview: Schemas['BillingOverview'];
    canManage: boolean;
}) {
    const t = useT();
    const ask = useConfirm();
    const router = useRouter();
    const [pending, start] = useTransition();
    const cards = o.cards;
    const run = (fn: () => Promise<ActionResult<unknown>>) =>
        start(async () => {
            if (notify(await fn())) router.refresh();
        });
    return (
        <Section
            title={t('cards.saved.title')}
            description={t('cards.saved.description')}
        >
            <div className="grid gap-3" data-testid="saved-cards">
                {cards.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('cards.saved.none')}
                    </p>
                ) : (
                    cards.map((c) => (
                        <div
                            key={c.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"
                            data-testid="saved-card"
                            data-last4={c.last4}
                        >
                            <div className="flex items-center gap-3">
                                <span className="flex size-10 items-center justify-center rounded-lg bg-muted">
                                    <CreditCard className="size-5" />
                                </span>
                                <div className="grid">
                                    <span className="font-medium">
                                        {(c.brand || 'Card').toUpperCase()} ••••{' '}
                                        {c.last4}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {[
                                            c.bank,
                                            c.expiry_month && c.expiry_year
                                                ? t('cards.saved.expires', {
                                                      month: String(
                                                          c.expiry_month,
                                                      ).padStart(2, '0'),
                                                      year: String(
                                                          c.expiry_year,
                                                      ),
                                                  })
                                                : '',
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                </div>
                                {c.is_default && (
                                    <Badge variant="outline">
                                        <Star className="size-3" />
                                        {t('cards.saved.default')}
                                    </Badge>
                                )}
                            </div>
                            {canManage && (
                                <div className="flex gap-2">
                                    {!c.is_default && (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={pending}
                                            onClick={() =>
                                                run(() =>
                                                    setDefaultCardAction(c.id),
                                                )
                                            }
                                        >
                                            {t('cards.saved.makeDefault')}
                                        </Button>
                                    )}
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        disabled={pending}
                                        data-testid="delete-card"
                                        onClick={async () => {
                                            if (
                                                await ask({
                                                    destructive: true,
                                                    confirmLabel:
                                                        t('cards.saved.delete'),
                                                    title: t(
                                                        'cards.saved.deleteTitle',
                                                    ),
                                                    description: t(
                                                        'cards.saved.deleteBody',
                                                    ),
                                                })
                                            ) {
                                                run(() =>
                                                    deleteCardAction(c.id),
                                                );
                                            }
                                        }}
                                    >
                                        <Trash2 />
                                        {t('cards.saved.delete')}
                                    </Button>
                                </div>
                            )}
                        </div>
                    ))
                )}
                {canManage && o.card_payments.enabled && (
                    <div className="flex items-start justify-between gap-4 rounded-xl border p-3">
                        <div className="grid gap-1">
                            <Label htmlFor="auto-renew">
                                {t('cards.autoRenew.label')}
                            </Label>
                            <p className="text-xs text-muted-foreground">
                                {cards.length === 0
                                    ? t('cards.autoRenew.needsCard')
                                    : t('cards.autoRenew.hint', {
                                          days: String(
                                              o.card_payments
                                                  .auto_renew_days_before,
                                          ),
                                      })}
                            </p>
                        </div>
                        <Switch
                            id="auto-renew"
                            checked={o.subscription.auto_renew}
                            disabled={pending || cards.length === 0}
                            data-testid="auto-renew"
                            onCheckedChange={(v) =>
                                run(() => setAutoRenewAction(v))
                            }
                        />
                    </div>
                )}
            </div>
        </Section>
    );
}

/** A contact tier's range in the viewer's language. */
export function useTierRange() {
    const t = useT();
    const locale = useLocale();
    const n = (v: number) => v.toLocaleString(intlLocale(locale));
    return (tier: Schemas['ContactTier']) =>
        tier.max_contacts === 0
            ? t('cards.tier.unlimited', {
                  min: n(Math.max(tier.min_contacts, 1)),
              })
            : t('cards.tier.range', {
                  min: n(tier.min_contacts),
                  max: n(tier.max_contacts),
              });
}
