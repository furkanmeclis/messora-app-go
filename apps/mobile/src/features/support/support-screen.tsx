import { useRouter } from 'expo-router';
import { LifeBuoy, MessageSquareHeart, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import {
    Badge,
    Chip,
    ChipRow,
    EmptyState,
    ErrorState,
    IconButton,
    ListRow,
    OfflineBanner,
    Screen,
    SkeletonRow,
    SplitView,
    Text,
} from '@/ui';

import {
    useSupportSummary,
    useTickets,
    type Ticket,
    type TicketStatus,
} from './api';
import { FeedbackSheet } from './feedback-sheet';
import { NoTicketSelected, STATUS_TONE, TicketView } from './ticket-view';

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
        <View style={{ padding: spacing.lg, gap: spacing.sm }}>
            {summary.data ? (
                <Text
                    variant="caption"
                    color="textMuted"
                    testID="support-summary"
                >
                    {t('support.summary', {
                        open: summary.data.open,
                        unread: summary.data.unread,
                    })}
                </Text>
            ) : null}
            <ChipRow>
                <Chip
                    label={t('support.filter.all')}
                    selected={!status}
                    onPress={() => setStatus(undefined)}
                />
                {STATUSES.map((s) => (
                    <Chip
                        key={s}
                        testID={`support-status-${s}`}
                        label={t(`support.status.${s}`)}
                        selected={status === s}
                        onPress={() => setStatus(status === s ? undefined : s)}
                    />
                ))}
                <Chip
                    label={t('support.filter.mine')}
                    selected={mine}
                    onPress={() => setMine((m) => !m)}
                />
            </ChipRow>
        </View>
    );
    if (list.isError && !list.data)
        return (
            <ErrorState
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );
    return (
        <FlatList
            testID="ticket-list"
            data={list.data ?? []}
            keyExtractor={(x) => x.id}
            ListHeaderComponent={header}
            refreshControl={
                <RefreshControl
                    refreshing={list.isRefetching}
                    onRefresh={() => {
                        void list.refetch();
                        void summary.refetch();
                    }}
                    tintColor={colors.primary}
                />
            }
            ListEmptyComponent={
                list.isPending ? (
                    <View>
                        <SkeletonRow />
                        <SkeletonRow />
                        <SkeletonRow />
                    </View>
                ) : (
                    <EmptyState
                        icon={LifeBuoy}
                        title={t('support.emptyTitle')}
                        body={t('support.emptyBody')}
                    />
                )
            }
            renderItem={({ item }) => (
                <ListRow
                    testID={`ticket-${item.id}`}
                    title={item.subject}
                    subtitle={`${item.number} · ${formatWhen(item.last_activity_at, intl)}`}
                    selected={item.id === selectedId}
                    onPress={() => onSelect(item)}
                    trailing={
                        <View
                            style={{
                                flexDirection: 'row',
                                gap: spacing.xs,
                                alignItems: 'center',
                            }}
                        >
                            {item.unread ? (
                                <Badge tone="danger" label={t('support.new')} />
                            ) : null}
                            <Badge
                                tone={STATUS_TONE[item.status]}
                                label={t(`support.status.${item.status}`)}
                            />
                        </View>
                    }
                />
            )}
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
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [feedback, setFeedback] = useState(false);
    return (
        <ModuleGate module="support">
            <Screen
                testID="support-screen"
                title={t('support.title')}
                scroll={false}
                actions={
                    <View style={{ flexDirection: 'row' }}>
                        <IconButton
                            testID="support-feedback"
                            icon={MessageSquareHeart}
                            label={t('support.feedback.title')}
                            onPress={() => setFeedback(true)}
                        />
                        <IconButton
                            testID="support-new"
                            icon={Plus}
                            label={t('support.newTicket')}
                            tone="primary"
                            onPress={() => router.push('/support/new' as never)}
                        />
                    </View>
                }
            >
                <OfflineBanner />
                <View style={{ flex: 1 }}>
                    <SplitView
                        list={
                            <TicketList
                                selectedId={split ? selected : undefined}
                                onSelect={(x) =>
                                    split
                                        ? setSelected(x.id)
                                        : router.push(
                                              `/support/${x.id}` as never,
                                          )
                                }
                            />
                        }
                        detail={
                            selected ? (
                                <TicketView key={selected} id={selected} />
                            ) : (
                                <NoTicketSelected />
                            )
                        }
                    />
                </View>
                <FeedbackSheet
                    visible={feedback}
                    onClose={() => setFeedback(false)}
                    fromRoute="/support"
                />
            </Screen>
        </ModuleGate>
    );
}
