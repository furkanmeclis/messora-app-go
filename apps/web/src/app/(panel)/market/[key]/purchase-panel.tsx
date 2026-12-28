'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CreditCard, Sparkles } from 'lucide-react';
import { notify } from '@/components/notify';
import { useOrderConsent } from '@/components/order-consent';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import { BILLING_PAGE } from '@/lib/billing';
import {
    canBuy,
    canCancel,
    canResume,
    money,
    needsHigherPlan,
    subtotal,
    trialOffer,
} from '@/lib/extension-offer';
import { PLAN_PAGE } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import {
    purchaseExtensionsAction,
    setExtensionCancelAction,
    startExtensionTrialAction,
} from '../actions';
import { OfferBadges } from '../offer-badge';
import { useRightText } from './right-text';

/**
 * Buying an extension (docs/BILLING.md "Extensions"): its offer and price
 * in the workspace's currency; Buy, Start trial, Cancel at period end (or
 * undo it). A hidden extension shows the upgrade link instead. canPurchase:
 * the member may buy (settings.update). A package has its own panel
 * (package-panel.tsx).
 */
export function PurchasePanel({
    main,
    canPurchase,
    plans,
}: {
    main: {
        key: string;
        name: string;
        free: boolean;
        offer: Schemas['ExtensionOffer'];
    };
    canPurchase: boolean;
    /** The names of the plans that include it. */
    plans: string[];
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const rightText = useRightText();
    const [pending, start] = useTransition();
    const order = useOrderConsent();
    const buyable = canBuy(main.offer);
    const sum = subtotal([main.offer.price]);
    const trial = trialOffer(main.offer);
    const hidden = needsHigherPlan(main.offer);

    if (!hidden && !buyable && trial === null && !main.offer.right) return null;

    const done = () => router.refresh();
    const buy = () =>
        start(async () => {
            const consent = await order([{ extension: main.key }]);
            if (!consent) return;
            notify(await purchaseExtensionsAction([main.key], consent));
            done();
        });
    const tryIt = () =>
        start(async () => {
            const r = await startExtensionTrialAction(main.key);
            notify(r);
            done();
        });
    const setCancel = (key: string, cancel: boolean) =>
        start(async () => {
            const r = await setExtensionCancelAction(key, cancel);
            notify(r);
            done();
        });

    const status = rightText(main.offer);

    return (
        <Card data-testid="extension-purchase">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <CreditCard className="size-4 text-primary" />
                    {t('market.offer.title')}
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
                {hidden ? (
                    <div className="space-y-3" data-testid="offer-hidden">
                        <OfferBadges free={main.free} offer={main.offer} />
                        <p className="text-muted-foreground">
                            {plans.length > 0
                                ? t('market.offer.upgradePlans', {
                                      plans: plans.join(', '),
                                  })
                                : t('market.offer.upgradeHint')}
                        </p>
                        <Button asChild className="w-full">
                            <Link href={PLAN_PAGE}>
                                {t('market.offer.upgradeCta')}
                            </Link>
                        </Button>
                    </div>
                ) : (
                    <>
                        <div
                            className="flex items-start justify-between gap-2.5 rounded-lg border px-3 py-2.5"
                            data-testid="offer-member"
                            data-extension-key={main.key}
                        >
                            <div className="min-w-0 space-y-1">
                                <p className="font-medium">{main.name}</p>
                                <OfferBadges
                                    free={main.free}
                                    offer={main.offer}
                                />
                                {status && (
                                    <p className="text-xs text-muted-foreground">
                                        {status}
                                    </p>
                                )}
                            </div>
                            {canPurchase &&
                                (canCancel(main.offer) ||
                                    canResume(main.offer)) && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        disabled={pending}
                                        onClick={() =>
                                            setCancel(
                                                main.key,
                                                canCancel(main.offer),
                                            )
                                        }
                                        data-testid={
                                            canCancel(main.offer)
                                                ? 'offer-cancel'
                                                : 'offer-resume'
                                        }
                                    >
                                        {t(
                                            canCancel(main.offer)
                                                ? 'market.offer.cancel'
                                                : 'market.offer.resume',
                                        )}
                                    </Button>
                                )}
                        </div>
                        {buyable && (
                            <div
                                className="flex items-baseline justify-between gap-2"
                                data-testid="offer-subtotal"
                            >
                                <span className="text-muted-foreground">
                                    {t('market.offer.subtotal')}
                                </span>
                                <span className="text-right font-semibold tabular-nums">
                                    {sum.month === null && sum.once === null
                                        ? t('market.offer.nothing')
                                        : [
                                              sum.month !== null &&
                                                  t('market.offer.perMonth', {
                                                      price:
                                                          money(
                                                              sum.month,
                                                              sum.currency,
                                                              locale,
                                                          ) ?? '',
                                                  }),
                                              sum.once !== null &&
                                                  t('market.offer.once', {
                                                      price:
                                                          money(
                                                              sum.once,
                                                              sum.currency,
                                                              locale,
                                                          ) ?? '',
                                                  }),
                                          ]
                                              .filter(Boolean)
                                              .join(' + ')}
                                </span>
                            </div>
                        )}
                        {canPurchase && (
                            <div className="space-y-2">
                                {buyable && (
                                    <Button
                                        type="button"
                                        className="w-full"
                                        disabled={pending}
                                        onClick={buy}
                                        data-testid="offer-buy"
                                    >
                                        {pending ? <Spinner /> : <CreditCard />}
                                        {t('market.offer.buy')}
                                    </Button>
                                )}
                                {trial !== null && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="w-full"
                                        disabled={pending}
                                        onClick={tryIt}
                                        data-testid="offer-trial"
                                    >
                                        <Sparkles />
                                        {t('market.offer.startTrial', {
                                            days: trial,
                                        })}
                                    </Button>
                                )}
                                {buyable && (
                                    <p className="text-xs text-muted-foreground">
                                        {t('market.offer.buyHint')}{' '}
                                        <Link
                                            href={BILLING_PAGE}
                                            className="text-primary hover:underline"
                                        >
                                            {t('market.offer.billing')}
                                        </Link>
                                    </p>
                                )}
                            </div>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    );
}
