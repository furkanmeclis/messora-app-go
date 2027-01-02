import { Image } from 'expo-image';
import { Gift } from 'lucide-react-native';
import { View } from 'react-native';

import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useAuthHeaders } from '@/features/inbox/media';
import { assetContentUrl } from '@/features/library/api';
import { useI18n } from '@/i18n/i18n';
import { formatIn } from '@/ui/date';

import { STATUS_ICON, statusTone, type Offer } from './form';
import { Pill } from './pill';

export function OfferStatusBadge({ status }: { status: Offer['status'] }) {
    const t = useI18n().t;
    return (
        <Pill
            icon={STATUS_ICON[status]}
            tone={statusTone(status)}
            label={t(`offers.statuses.${status}`)}
        />
    );
}

/**
 * When the offer runs, "12 Dec, 10:00" each, in the app's language and on
 * the clock of the person's time zone.
 */
export function formatPeriod(
    o: Pick<Offer, 'starts_at' | 'ends_at'>,
    intl: string,
    zone: string,
) {
    const d = (iso: string) =>
        formatIn(iso, zone, intl, {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
        });
    return { start: d(o.starts_at), end: d(o.ends_at) };
}

/** The offer's image: a library file (with the token) or an https URL. */
export function OfferImage({
    assetId,
    url,
    size,
}: {
    assetId?: string | null;
    url?: string | null;
    size: number;
}) {
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const { colors } = useTheme();
    const uri = assetId
        ? assetContentUrl(ws, assetId, { thumbnail: true })
        : url || undefined;
    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: Math.min(12, size / 4),
                overflow: 'hidden',
                backgroundColor: colors.surfaceSunken,
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            {uri && (!assetId || headers) ? (
                <Image
                    source={{ uri, headers: assetId ? headers : undefined }}
                    style={{ width: size, height: size }}
                    contentFit="cover"
                    accessibilityIgnoresInvertColors
                />
            ) : (
                <Gift color={colors.textMuted} size={Math.min(28, size / 2)} />
            )}
        </View>
    );
}
