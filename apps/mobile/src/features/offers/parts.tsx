import { Image } from 'expo-image';
import { Gift } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { minTouchTarget } from '@/design/tokens';
import { useAuthHeaders } from '@/features/inbox/media';
import { assetContentUrl } from '@/features/library/api';
import { useI18n } from '@/i18n/i18n';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { shiftIso, statusTone, type Offer } from './form';
import { Pill } from './pill';

export function OfferStatusBadge({ status }: { status: Offer['status'] }) {
    const t = useI18n().t;
    return (
        <Pill
            tone={statusTone(status)}
            label={t(`offers.statuses.${status}`)}
        />
    );
}

/** "12 Dec 10:00 – 19 Dec 10:00" in the app's language. */
export function formatPeriod(
    o: Pick<Offer, 'starts_at' | 'ends_at'>,
    intl: string,
) {
    const f = new Intl.DateTimeFormat(intl, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
    const d = (s: string) => {
        const x = new Date(s);
        return Number.isNaN(x.getTime()) ? '' : f.format(x);
    };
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

/**
 * A date and time moved with buttons (no native picker needed). Drawn in
 * React Native; inside a `Form` it sits in an `RNHostView`.
 */
export function DateStepper({
    label,
    value,
    onChange,
    error,
    testID,
}: {
    label: string;
    value: string;
    onChange: (iso: string) => void;
    error?: string;
    testID?: string;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const d = new Date(value);
    const shown = Number.isNaN(d.getTime())
        ? '—'
        : new Intl.DateTimeFormat(intl, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
          }).format(d);
    const step = (min: number) => onChange(shiftIso(value, min));
    return (
        <View testID={testID} style={{ gap: spacing.xs, paddingVertical: 4 }}>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: error ? colors.danger : colors.textMuted },
                ]}
            >
                {label}
            </Text>
            <View
                accessible
                accessibilityLabel={`${label}: ${shown}`}
                accessibilityRole="adjustable"
                accessibilityActions={[
                    { name: 'increment' },
                    { name: 'decrement' },
                ]}
                onAccessibilityAction={(e) =>
                    step(e.nativeEvent.actionName === 'increment' ? 60 : -60)
                }
                style={{ flexDirection: 'row', alignItems: 'center' }}
            >
                <StepButton
                    label={t('offers.stepper.minusDay')}
                    text="−1d"
                    onPress={() => step(-1440)}
                />
                <StepButton
                    label={t('offers.stepper.minusHour')}
                    text="−1h"
                    onPress={() => step(-60)}
                />
                <Text
                    numberOfLines={2}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { flex: 1, textAlign: 'center', color: colors.text },
                    ]}
                >
                    {shown}
                </Text>
                <StepButton
                    label={t('offers.stepper.plusHour')}
                    text="+1h"
                    onPress={() => step(60)}
                />
                <StepButton
                    label={t('offers.stepper.plusDay')}
                    text="+1d"
                    onPress={() => step(1440)}
                    testID={testID ? `${testID}-plus-day` : undefined}
                />
            </View>
            {error ? (
                <Text
                    role="alert"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.danger }]}
                >
                    {error}
                </Text>
            ) : null}
        </View>
    );
}

function StepButton({
    label,
    text,
    onPress,
    testID,
}: {
    label: string;
    text: string;
    onPress: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            onPress={onPress}
            style={({ pressed }) => ({
                minWidth: minTouchTarget,
                height: minTouchTarget,
                borderRadius: minTouchTarget / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? colors.primarySoft : 'transparent',
            })}
        >
            <Text
                maxFontSizeMultiplier={1.3}
                style={[
                    systemType.subhead,
                    { color: colors.primary, fontWeight: '600' },
                ]}
            >
                {text}
            </Text>
        </Pressable>
    );
}
