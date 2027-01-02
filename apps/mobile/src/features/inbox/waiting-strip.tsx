import { useRouter } from 'expo-router';
import { ChevronRight, ListTodo } from 'lucide-react-native';
import { Platform, Pressable, Text, View } from 'react-native';

import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useWaiting } from '@/features/assistant/api';
import { OraLive } from '@/features/assistant/ora-icon';
import { useOpsLive, useOpsOverview } from '@/features/dashboard/api';
import { attentionOf, waitingCount } from '@/features/dashboard/attention';
import { useI18n } from '@/i18n/i18n';
import { findModule, moduleAccess } from '@/navigation/modules';
import { IconBox, MAX_FONT_SCALE, systemType } from '@/ui/kit';

/** The overview inside the More tab (the home on phones). */
export const OVERVIEW_ROUTE = '/(app)/(tabs)/(more)/overview';

/**
 * One line above the inbox list: "{n} things are waiting for you ›",
 * opening the overview. It reads the overview's own query, so both count
 * the same (danger and warning rows; reminders never count). Hidden at
 * zero and when the member cannot open the overview. Beside it: how many
 * changes of Ora wait for the member's approval, opening Ora.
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
    const ora = moduleAccess(findModule('assistant')!, me.data);
    const approvals = (
        useWaiting(Boolean(me.data) && ora.visible && !ora.locked).data ?? []
    )
        .filter((x) => x.kind === 'approval')
        .reduce((n, x) => n + x.count, 0);
    const items =
        on && ops.data
            ? attentionOf(t, locale, ops.data, (iso) => iso, {
                  mfaEnabled: true,
                  setupCompleted: null,
                  // Only the count is shown: the ages in the notes do not
                  // matter.
                  now: ops.dataUpdatedAt,
              }).items
            : [];
    const count = waitingCount(items);
    if (count === 0 && approvals === 0) return null;
    const urgent = items.some((x) => x.tone === 'danger');
    const label = t('inbox.waitingStrip', { count });
    const oraLabel = t('inbox.approvals', { count: approvals });
    const toOra = () => router.push('/assistant' as never);
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
            }}
        >
            {count > 0 ? (
                <Pressable
                    testID="waiting-strip"
                    role="link"
                    accessibilityLabel={label}
                    onPress={() => router.push(OVERVIEW_ROUTE as never)}
                    android_ripple={{ color: colors.border }}
                    style={({ pressed }) => ({
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                        minHeight: 48,
                        paddingLeft: spacing.lg,
                        paddingVertical: spacing.sm,
                        opacity: pressed && Platform.OS === 'ios' ? 0.6 : 1,
                    })}
                >
                    <IconBox
                        icon={ListTodo}
                        tone={urgent ? 'danger' : 'warning'}
                        size={32}
                    />
                    <Text
                        numberOfLines={2}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { flex: 1, color: colors.text, fontWeight: '600' },
                        ]}
                    >
                        {label}
                    </Text>
                    {approvals > 0 ? null : (
                        <ChevronRight
                            color={colors.textMuted}
                            size={16}
                            style={{ marginRight: spacing.lg }}
                        />
                    )}
                </Pressable>
            ) : null}
            {/* Changes Ora prepared and nobody has approved yet. */}
            {approvals > 0 ? (
                <Pressable
                    testID="ora-approvals"
                    role="link"
                    accessibilityLabel={`Ora, ${oraLabel}`}
                    onPress={toOra}
                    style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        minHeight: 48,
                        paddingHorizontal: spacing.lg,
                        opacity: pressed ? 0.6 : 1,
                    })}
                >
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            minHeight: 28,
                            paddingLeft: 7,
                            paddingRight: 10,
                            borderRadius: 14,
                            backgroundColor: colors.warningSoft,
                        }}
                    >
                        <OraLive state="approval" size={17} />
                        <Text
                            maxFontSizeMultiplier={1.4}
                            style={[
                                systemType.footnote,
                                {
                                    color: colors.onWarningSoft,
                                    fontWeight: '600',
                                },
                            ]}
                        >
                            {oraLabel}
                        </Text>
                    </View>
                    <ChevronRight color={colors.textMuted} size={16} />
                </Pressable>
            ) : null}
        </View>
    );
}
