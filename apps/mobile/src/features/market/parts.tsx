import { Puzzle } from 'lucide-react-native';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { Pill, type PillTone } from '@/ui/kit';

import { money } from '../campaigns/model';
import type { Extension } from './api';

type Offer = Extension['offer'];
type OfferState = Offer['state'];
type Translate = ReturnType<typeof useI18n>['t'];

const offerTones: Record<OfferState, PillTone> = {
    included: 'success',
    owned: 'success',
    purchasable: 'primary',
    hidden: 'neutral',
};

/** Only an included or owned extension installs; buying happens on the web. */
export const canInstall = (state: OfferState) =>
    state === 'included' || state === 'owned';

/** What the plan offers of an extension, as a capsule (text only). */
export function OfferPill({
    state,
    testID,
}: {
    state: OfferState;
    testID?: string;
}) {
    const { t } = useI18n();
    return (
        <Pill
            testID={testID}
            label={t(`market.offer.${state}`)}
            tone={offerTones[state]}
        />
    );
}

/**
 * The list price as one line ("₺100.00 / month", "$20.00 one-time"), or
 * null without a price. Only shown before the workspace has the right.
 */
export function offerPrice(offer: Offer, t: Translate, intl: string) {
    const p = offer.price;
    if (!p || offer.state !== 'purchasable') return null;
    if (p.model === 'one_time')
        return p.once
            ? t('market.price.once', {
                  amount: money(p.once, p.currency, intl),
              })
            : null;
    return p.month
        ? t('market.price.month', { amount: money(p.month, p.currency, intl) })
        : null;
}

/** "Try: 14 days" while the trial can start, else null. */
export function offerTrial(offer: Offer, t: Translate) {
    return offer.trial_available && offer.trial_days
        ? t('market.price.trial', { days: offer.trial_days })
        : null;
}

/** The price and trial capsules of a purchasable extension (text only). */
export function PriceBadges({ offer }: { offer: Offer }) {
    const { t, intl } = useI18n();
    const price = offerPrice(offer, t, intl);
    const trial = offerTrial(offer, t);
    return (
        <>
            {price ? (
                <Pill testID="extension-price" label={price} tone="neutral" />
            ) : null}
            {trial ? (
                <Pill testID="extension-trial" label={trial} tone="primary" />
            ) : null}
        </>
    );
}

/** An extension's icon (its own SVG), or a generic one. */
export function ExtensionIcon({
    svg,
    size = 40,
}: {
    svg: string | null | undefined;
    size?: number;
}) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: size / 4,
                overflow: 'hidden',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surfaceSunken,
            }}
        >
            {svg ? (
                <SvgXml xml={svg} width={size} height={size} />
            ) : (
                <Puzzle color={colors.textMuted} size={size / 2} />
            )}
        </View>
    );
}
