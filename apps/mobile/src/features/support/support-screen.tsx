import { Stack, useRouter } from 'expo-router';
import { LifeBuoy, MessageSquareHeart, SquarePen } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    Cell,
    ChipBar,
    FilterChip,
    HeaderButton,
    MAX_FONT_SCALE,
    NativeList,
    systemType,
    hasLargeTitle,
} from '@/ui/kit';

import {
    useSupportSummary,
    useTickets,
    type Ticket,
    type TicketStatus,
} from './api';
import { FeedbackSheet } from './feedback-sheet';
import { Pill, STATUS_TONE } from './parts';
import { NoTicketSelected, TicketView } from './ticket-view';

const STATUSES: TicketStatus[] = ['open', 'pending', 'resolved', 'closed'];

function TicketList({
    selectedId,
    onSelect,
}: {
    selectedId?: string;
    onSelect: (t: Ticket) => void;
}) {
    const t = useT();
    const { intl } = useI18n();
    const { colors, spacing } = useTheme();
    const [status, setStatus] = useState<TicketStatus | undefined>();
    const [mine, setMine] = useState(false);
    const summary = useSupportSummary();
    const list = useTickets({ status, mine });
    const header = (
        <View style={{ paddingTop: spacing.xs }}>
            <OfflineBanner />
            {summary.data ? (
                <Text
                    testID="support-summary"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        {
                            color: colors.textMuted,
                            paddingHorizontal: spacing.lg,
                        },
                    ]}
                >
                    {t('support.summary', {
                        open: summary.data.open,
                        unread: summary.data.unread,
                    })}
                </Text>
            ) : null}
            <ChipBar label={t('support.filter.all')}>
                <FilterChip
                    label={t('support.filter.all')}
                    selected={!status}
                    onPress={() => setStatus(undefined)}
                />
                {STATUSES.map((s) => (
                    <FilterChip
                        key={s}
                        testID={`support-status-${s}`}
                        label={t(`support.status.${s}`)}
                        selected={status === s}
                        onPress={() => setStatus(status === s ? undefined : s)}
                    />
                ))}
                <FilterChip
                    testID="support-mine"
                    label={t('support.filter.mine')}
                    selected={mine}
                    onPress={() => setMine((m) => !m)}
                />
            </ChipBar>
        </View>
    );
    return (
        <NativeList
            testID="ticket-list"
            query={{
                ...list,
                refetch: () => {
                    void summary.refetch();
                    return list.refetch();
                },
            }}
            data={list.data ?? []}
            keyExtractor={(x) => x.id}
            extraData={selectedId}
            header={header}
            empty={{
                icon: LifeBuoy,
                title: t('support.emptyTitle'),
                body: t('support.emptyBody'),
            }}
            renderItem={({ item }) => {
                const statusLabel = t(`support.status.${item.status}`);
                return (
                    <Cell
                        testID={`ticket-${item.id}`}
                        title={item.subject}
                        strong={item.unread}
                        meta={formatWhen(item.last_activity_at, intl)}
                        metaAccent={item.unread}
                        subtitle={item.number}
                        selected={item.id === selectedId}
                        onPress={() => onSelect(item)}
                        accessibilityLabel={[
                            item.subject,
                            item.number,
                            statusLabel,
                            item.unread ? t('support.new') : '',
                        ]
                            .filter(Boolean)
                            .join(', ')}
                        accessories={
                            <View
                                style={{
                                    flexDirection: 'row',
                                    gap: spacing.xs,
                                    alignItems: 'center',
                                }}
                            >
                                {item.unread ? (
                                    <Pill
                                        tone="danger"
                                        label={t('support.new')}
                                    />
                                ) : null}
                                <Pill
                                    tone={STATUS_TONE[item.status]}
                                    label={statusLabel}
                                />
                            </View>
                        }
                    />
                );
            }}
        />
    );
}

/**
 * Help and support: the workspace's tickets with their conversations, a new
 * ticket and quick feedback. Tablets show the list and the ticket side by side.
 */
export function SupportScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const { split, listWidth } = useLayout();
    const { colors } = useTheme();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [feedback, setFeedback] = useState(false);
    const list = (
        <TicketList
            selectedId={split ? selected : undefined}
            onSelect={(x) =>
                split
                    ? setSelected(x.id)
                    : router.push(`/support/${x.id}` as never)
            }
        />
    );
    return (
        <ModuleGate module="support">
            <View testID="support-screen" style={{ flex: 1 }}>
                <Stack.Screen
                    options={{
                        title: t('support.title'),
                        headerLargeTitle:
                            hasLargeTitle(t('support.title')) && !split,
                        headerRight: () => (
                            <View style={{ flexDirection: 'row', gap: 4 }}>
                                <HeaderButton
                                    testID="support-feedback"
                                    icon={MessageSquareHeart}
                                    label={t('support.feedback.title')}
                                    onPress={() => setFeedback(true)}
                                />
                                <HeaderButton
                                    testID="support-new"
                                    icon={SquarePen}
                                    label={t('support.newTicket')}
                                    onPress={() =>
                                        router.push('/support/new' as never)
                                    }
                                />
                            </View>
                        ),
                    }}
                />
                {split ? (
                    <View style={{ flex: 1, flexDirection: 'row' }}>
                        <View
                            testID="split-list"
                            style={{
                                width: listWidth,
                                borderRightWidth: 1,
                                borderRightColor: colors.border,
                            }}
                        >
                            {list}
                        </View>
                        <View testID="split-detail" style={{ flex: 1 }}>
                            {selected ? (
                                <TicketView
                                    key={selected}
                                    id={selected}
                                    embedded
                                />
                            ) : (
                                <NoTicketSelected />
                            )}
                        </View>
                    </View>
                ) : (
                    list
                )}
                <FeedbackSheet
                    visible={feedback}
                    onClose={() => setFeedback(false)}
                    fromRoute="/support"
                />
            </View>
        </ModuleGate>
    );
}
