import { Stack, useRouter } from 'expo-router';
import { Ticket as TicketIcon } from 'lucide-react-native';
import { useMemo, useState } from 'react';

import { useI18n } from '@/i18n/i18n';
import {
    Cell,
    ChipBar,
    MenuChip,
    NativeList,
    Pill,
    type PillTone,
} from '@/ui/kit';

import { useTickets, type Ticket, type TicketStatus } from './api';

export const TICKET_STATUSES: readonly TicketStatus[] = [
    'open',
    'waiting_customer',
    'waiting_internal',
    'resolved',
    'closed',
];

export function priorityTone(p: Ticket['priority']): PillTone {
    return p === 'urgent' ? 'danger' : p === 'high' ? 'warning' : 'neutral';
}

/** The tickets of my departments, by status. */
export function TicketsScreen() {
    const { t } = useI18n();
    const router = useRouter();
    const [status, setStatus] = useState<TicketStatus | undefined>('open');
    const list = useTickets({ status });
    const items = useMemo(
        () => (list.data?.pages ?? []).flatMap((p) => p.data),
        [list.data],
    );
    return (
        <>
            <Stack.Screen options={{ title: t('tickets.title') }} />
            <NativeList
                testID="tickets-list"
                query={list}
                data={items}
                keyExtractor={(x) => x.id}
                header={
                    <ChipBar label={t('tickets.changeStatus')}>
                        <MenuChip
                            testID="tickets-status"
                            label={t('tickets.changeStatus')}
                            value={status ?? '-'}
                            options={[
                                { id: '-', title: t('inbox.chips.all') },
                                ...TICKET_STATUSES.map((s) => ({
                                    id: s,
                                    title: t(`tickets.statuses.${s}`),
                                })),
                            ]}
                            onChange={(id) =>
                                setStatus(
                                    id === '-'
                                        ? undefined
                                        : (id as TicketStatus),
                                )
                            }
                        />
                    </ChipBar>
                }
                empty={{
                    icon: TicketIcon,
                    title: t('tickets.empty'),
                    body: t('tickets.emptyBody'),
                }}
                renderItem={({ item }) => (
                    <Cell
                        testID="ticket-row"
                        title={`${t('tickets.number', { number: item.number })} ${item.subject}`}
                        subtitle={[
                            item.contact.name,
                            item.department?.name,
                            item.assignee?.name ?? t('tickets.unassigned'),
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                        accessories={
                            <Pill
                                label={t(`tickets.priorities.${item.priority}`)}
                                tone={priorityTone(item.priority)}
                            />
                        }
                        meta={t(`tickets.statuses.${item.status}`)}
                        onPress={() => router.push(`/tickets/${item.id}`)}
                    />
                )}
            />
        </>
    );
}
