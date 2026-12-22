import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Platform, Pressable, Text, View } from 'react-native';

import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useOpsLive, useOpsOverview } from '@/features/dashboard/api';
import { attentionOf, waitingCount } from '@/features/dashboard/attention';
import { useI18n } from '@/i18n/i18n';
import { findModule, moduleAccess } from '@/navigation/modules';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

/** The overview inside the More tab (the home on phones). */
export const OVERVIEW_ROUTE = '/(app)/(tabs)/(more)/overview';

/**
 * One line above the inbox list: "{n} things are waiting for you ›",
 * opening the overview. It reads the overview's own query, so both count
 * the same (danger and warning rows; reminders never count). Hidden at
 * zero and when the member cannot open the overview.
 */
export function WaitingStrip() {
    const { t, locale } = useI18n();
    const router = useRouter();
    const me = useMe();
    const { colors, spacing } = useTheme();
    const access = moduleAccess(findModule('overview')!, me.data);
    const on = Boolean(me.data) && access.visible && !access.locked;
    // No polling here; inbox events do not re-read it either (every
    // message would): ops hints, re-syncs and going stale do.
    const ops = useOpsOverview({ enabled: on, poll: false });
    useOpsLive({ enabled: on, mode: 'strip' });
    if (!on || !ops.data) return null;
    const { items } = attentionOf(t, locale, ops.data, (iso) => iso, {
        mfaEnabled: true,
        setupCompleted: null,
        // Only the count is shown: the ages in the notes do not matter.
        now: ops.dataUpdatedAt,
    });
    const count = waitingCount(items);
    if (count === 0) return null;
    const urgent = items.some((x) => x.tone === 'danger');
    const label = t('inbox.waitingStrip', { count });
    const ios = Platform.OS === 'ios';
    return (
        <Pressable
            testID="waiting-strip"
            role="link"
            accessibilityLabel={label}
            onPress={() => router.push(OVERVIEW_ROUTE as never)}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                backgroundColor:
                    pressed && ios ? colors.surfaceSunken : colors.surface,
            })}
        >
            <View
                style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: urgent ? colors.danger : colors.warning,
                }}
            />
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    { flex: 1, color: colors.text, fontWeight: '600' },
                ]}
            >
                {label}
            </Text>
            <ChevronRight color={colors.textMuted} size={16} />
        </Pressable>
    );
}
