'use client';

import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useLocale, useT } from '@/i18n/client';
import { headlinePrice, offerBadge, trialOffer } from '@/lib/extension-offer';
import { PLAN_PAGE } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

/**
 * The offer of an extension to the workspace: included in the plan (free),
 * owned, purchasable with its price in the billing currency, the trial,
 * or "on a higher plan" with a link to the plan page (withUpgrade; a card
 * that is itself a link leaves the link out).
 */
export function OfferBadges({
    free,
    offer,
    withUpgrade = false,
    className,
}: {
    free: boolean;
    offer: Schemas['ExtensionOffer'];
    withUpgrade?: boolean;
    className?: string;
}) {
    const t = useT();
    const locale = useLocale();
    const b = offerBadge(free, offer);
    const trial = trialOffer(offer);
    const green = 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    let main: React.ReactNode;
    switch (b.kind) {
        case 'free':
            main = (
                <Badge variant="secondary" className={green}>
                    {t('market.free')}
                </Badge>
            );
            break;
        case 'included':
            main = (
                <Badge variant="secondary" className={green}>
                    {t('market.offer.included')}
                </Badge>
            );
            break;
        case 'owned':
            main = <Badge variant="secondary">{t('market.offer.owned')}</Badge>;
            break;
        case 'purchasable': {
            const p = headlinePrice(b.price, locale);
            main = (
                <Badge variant="outline" data-testid="offer-price">
                    {p
                        ? t(
                              p.per === 'month'
                                  ? 'market.offer.purchasableMonth'
                                  : 'market.offer.purchasableOnce',
                              { price: p.text },
                          )
                        : t('market.offer.purchasable')}
                </Badge>
            );
            break;
        }
        case 'upgrade':
            main = (
                <Badge variant="outline" className="text-muted-foreground">
                    <Lock />
                    {t('market.offer.upgrade')}
                </Badge>
            );
            break;
    }
    return (
        <span
            className={cn(
                'inline-flex flex-wrap items-center gap-1',
                className,
            )}
            data-testid="offer-badges"
            data-offer-state={offer.state}
        >
            {main}
            {trial !== null && (
                <Badge
                    variant="secondary"
                    className="bg-sky-500/10 text-sky-800 dark:text-sky-300"
                >
                    {t('market.offer.trial', { days: trial })}
                </Badge>
            )}
            {b.kind === 'upgrade' && withUpgrade && (
                <Link
                    href={PLAN_PAGE}
                    className="text-xs font-medium text-primary hover:underline"
                    data-testid="offer-upgrade"
                >
                    {t('market.offer.upgradeCta')}
                </Link>
            )}
        </span>
    );
}
