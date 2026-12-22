'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CreditCard, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useFormatDate } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import { BILLING_PAGE } from '@/lib/billing';
import {
    canBuy,
    canCancel,
    canResume,
    defaultSelection,
    money,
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

/** One extension of the panel: the page's own, or a package member. */
export type PurchaseRow = {
    key: string;
    name: string;
    free: boolean;
    offer: Schemas['ExtensionOffer'];
    /** The member's privacy declaration in short (null: not read). */
    privacy: { flows: number; subprocessor: boolean } | null;
};

/**
 * Buying an extension (docs/BILLING.md "Extensions"): its offer, and for a
 * package its members with checkboxes and the running subtotal in the
 * workspace's currency; Buy, Start trial, Cancel at period end (or undo
 * it). A hidden extension shows the upgrade link instead. canPurchase:
 * the member may buy (settings.update).
 */
export function PurchasePanel({
    main,
    members,
    canPurchase,
}: {
    main: PurchaseRow;
    members: PurchaseRow[];
    canPurchase: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const formatDate = useFormatDate();
    const [pending, start] = useTransition();
    const rows = useMemo(() => [main, ...members], [main, members]);
    const buyable = rows.filter((r) => canBuy(r.offer));
    // Only the page's own extension is checked at first; the member picks
    // the package's other parts.
    const [checked, setChecked] = useState<Set<string>>(() =>
        defaultSelection(main.key, buyable),
    );
    const selected = buyable.filter((r) => checked.has(r.key));
    const sum = subtotal(selected.map((r) => r.offer.price));
    const trial = trialOffer(main.offer);
    const hidden = main.offer.state === 'hidden';
    const isPackage = members.length > 0;

    if (
        !hidden &&
        buyable.length === 0 &&
        trial === null &&
        rows.every((r) => !r.offer.right)
    )
        return null;

    const done = () => router.refresh();
    const buy = () =>
        start(async () => {
            const r = await purchaseExtensionsAction(
                selected.map((x) => x.key),
            );
            if (r.ok && r.data.failed) {
                // Some were bought before a refusal: show both.
                const name = (key: string) =>
                    rows.find((x) => x.key === key)?.name ?? key;
                toast.warning(
                    t('market.offer.boughtPartly', {
                        bought: r.data.bought.map(name).join(', '),
                        failed: name(r.data.failed.key),
                        error: r.data.failed.message,
                    }),
                );
            } else {
                notify(r);
            }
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

    const rightText = (row: PurchaseRow): string | null => {
        const r = row.offer.right;
        if (!r) return null;
        const source = t(`market.offer.sources.${r.source}`);
        if (r.state === 'pending')
            return `${source} · ${t('market.offer.pending')}`;
        if (!r.ends_at) return `${source} · ${t('market.offer.permanent')}`;
        const renews =
            r.source === 'purchase' &&
            r.model === 'subscription' &&
            !r.cancel_at_period_end;
        return `${source} · ${t(
            renews ? 'market.offer.renews' : 'market.offer.ends',
            { date: formatDate(r.ends_at) },
        )}`;
    };

    return (
        <Card data-testid="extension-purchase">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <CreditCard className="size-4 text-primary" />
                    {t('market.offer.title')}
                </CardTitle>
                {isPackage && (
                    <CardDescription>
                        {t('market.offer.membersHint')}
                    </CardDescription>
                )}
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
                {hidden ? (
                    <div className="space-y-3" data-testid="offer-hidden">
                        <OfferBadges free={main.free} offer={main.offer} />
                        <p className="text-muted-foreground">
                            {t('market.offer.upgradeHint')}
                        </p>
                        <Button asChild className="w-full">
                            <Link href={PLAN_PAGE}>
                                {t('market.offer.upgradeCta')}
                            </Link>
                        </Button>
                    </div>
                ) : (
                    <>
                        <ul
                            className="divide-y rounded-lg border"
                            data-testid="offer-members"
                        >
                            {rows.map((row) => {
                                const can = canBuy(row.offer);
                                const status = rightText(row);
                                const id = `offer-${row.key}`;
                                return (
                                    <li
                                        key={row.key}
                                        className="flex items-start gap-2.5 px-3 py-2.5"
                                        data-testid="offer-member"
                                        data-extension-key={row.key}
                                    >
                                        {isPackage && (
                                            <Checkbox
                                                id={id}
                                                className="mt-0.5"
                                                checked={checked.has(row.key)}
                                                disabled={!can || !canPurchase}
                                                onCheckedChange={(v) =>
                                                    setChecked((s) => {
                                                        const n = new Set(s);
                                                        if (v === true)
                                                            n.add(row.key);
                                                        else n.delete(row.key);
                                                        return n;
                                                    })
                                                }
                                                aria-label={row.name}
                                            />
                                        )}
                                        <div className="min-w-0 flex-1 space-y-1">
                                            {row.key === main.key ? (
                                                <p className="font-medium">
                                                    {row.name}
                                                </p>
                                            ) : (
                                                <Link
                                                    href={`/market/${row.key}`}
                                                    className="font-medium hover:underline"
                                                >
                                                    {row.name}
                                                </Link>
                                            )}
                                            <OfferBadges
                                                free={row.free}
                                                offer={row.offer}
                                            />
                                            {status && (
                                                <p className="text-xs text-muted-foreground">
                                                    {status}
                                                </p>
                                            )}
                                            {isPackage && row.privacy && (
                                                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                                    <ShieldCheck className="size-3" />
                                                    {t('market.offer.privacy')}
                                                    {': '}
                                                    {row.privacy.flows > 0
                                                        ? t(
                                                              'market.offer.privacyFlows',
                                                              {
                                                                  count: row
                                                                      .privacy
                                                                      .flows,
                                                              },
                                                          )
                                                        : t(
                                                              'market.offer.privacyNone',
                                                          )}
                                                    {row.privacy.subprocessor
                                                        ? ` · ${t('market.privacy.subprocessor')}`
                                                        : ''}
                                                </p>
                                            )}
                                        </div>
                                        {canPurchase &&
                                            (canCancel(row.offer) ||
                                                canResume(row.offer)) && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    disabled={pending}
                                                    onClick={() =>
                                                        setCancel(
                                                            row.key,
                                                            canCancel(
                                                                row.offer,
                                                            ),
                                                        )
                                                    }
                                                    data-testid={
                                                        canCancel(row.offer)
                                                            ? 'offer-cancel'
                                                            : 'offer-resume'
                                                    }
                                                >
                                                    {canCancel(row.offer)
                                                        ? t(
                                                              'market.offer.cancel',
                                                          )
                                                        : t(
                                                              'market.offer.resume',
                                                          )}
                                                </Button>
                                            )}
                                    </li>
                                );
                            })}
                        </ul>
                        {buyable.length > 0 && (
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
                                {buyable.length > 0 && (
                                    <Button
                                        type="button"
                                        className="w-full"
                                        disabled={
                                            pending || selected.length === 0
                                        }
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
                                {buyable.length > 0 && (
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
