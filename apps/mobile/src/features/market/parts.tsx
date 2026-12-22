import { Puzzle } from 'lucide-react-native';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { Pill, type PillTone } from '@/ui/kit';

import type { Extension } from './api';

type OfferState = Extension['offer']['state'];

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
