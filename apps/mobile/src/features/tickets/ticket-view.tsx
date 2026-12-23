import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    ActionMenu,
    ErrorNotice,
    FilterChip,
    GroupBox,
    Pill,
    ScrollBody,
    SheetButton,
    StateView,
    TextField,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    useAddTicketNote,
    useTicket,
    useTicketNotes,
    useTicketSLA,
    useUpdateTicket,
} from './api';
import { slaBadge } from './logic';
import { TicketCompose } from './ticket-compose';
import { priorityTone, TICKET_STATUSES } from './tickets-screen';

/**
 * One ticket: its status (changeable), priority, department and assignee,
 * the SLA badge, writing to the customer and the internal notes.
 */
export function TicketView({ id }: { id: string }) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const router = useRouter();
    const { colors, spacing } = useTheme();
    const ticket = useTicket(id);
    const sla = useTicketSLA(id);
    const notes = useTicketNotes(id);
    const update = useUpdateTicket(id);
    const addNote = useAddTicketNote(id);
    const [note, setNote] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const [now] = useState(() => Date.now());

    if (ticket.isError)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, ticket.error)}
                onRetry={() => void ticket.refetch()}
            />
        );
    if (!ticket.data) return <StateView kind="loading" />;
    const tk = ticket.data;
    const badge = sla.data ? slaBadge(sla.data.clocks, now, 15) : null;
    const time = (iso: string) =>
        new Intl.DateTimeFormat(intl, {
            dateStyle: 'short',
            timeStyle: 'short',
        }).format(new Date(iso));

    return (
        <>
            <Stack.Screen
                options={{ title: t('tickets.number', { number: tk.number }) }}
            />
            <ScrollBody testID="ticket-view" keyboard>
                <View style={{ gap: spacing.md }}>
                    <Text style={[systemType.title, { color: colors.text }]}>
                        {tk.subject}
                    </Text>
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.sm,
                        }}
                    >
                        <ActionMenu
                            label={t('tickets.changeStatus')}
                            title={t('tickets.changeStatus')}
                            testID="ticket-status"
                            items={TICKET_STATUSES.map((s) => ({
                                id: s,
                                title: t(`tickets.statuses.${s}`),
                                checked: tk.status === s,
                            }))}
                            onSelect={(s) =>
                                update.mutate(
                                    { status: s as typeof tk.status },
                                    {
                                        onSuccess: () =>
                                            toast.show(
                                                t('tickets.statusChanged'),
                                                'success',
                                            ),
                                        onError: (err) =>
                                            toast.show(
                                                errorMessage(t, err),
                                                'error',
                                            ),
                                    },
                                )
                            }
                        >
                            <FilterChip
                                label={t(`tickets.statuses.${tk.status}`)}
                                selected
                            />
                        </ActionMenu>
                        <Pill
                            label={t(`tickets.priorities.${tk.priority}`)}
                            tone={priorityTone(tk.priority)}
                        />
                        {tk.department ? (
                            <Pill label={tk.department.name} />
                        ) : null}
                        {badge ? (
                            <Pill
                                testID="ticket-sla"
                                tone={badge.tone}
                                label={
                                    badge.due
                                        ? t('tickets.sla.due', {
                                              time: time(badge.due),
                                          })
                                        : t('tickets.sla.breached')
                                }
                            />
                        ) : null}
                        {sla.data?.window ? (
                            <Pill
                                tone={
                                    sla.data.window.open ? 'success' : 'neutral'
                                }
                                label={
                                    sla.data.window.open
                                        ? t('tickets.window.open')
                                        : t('tickets.window.closed')
                                }
                            />
                        ) : null}
                    </View>
                    <Text
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted },
                        ]}
                    >
                        {[
                            tk.contact.name,
                            tk.assignee?.name ?? t('tickets.unassigned'),
                        ].join(' · ')}
                    </Text>
                    {tk.conversation_id ? (
                        <FilterChip
                            label={t('tickets.openConversation')}
                            onPress={() =>
                                router.push(`/inbox/${tk.conversation_id}`)
                            }
                        />
                    ) : null}
                    <TicketCompose
                        ticket={tk}
                        windowOpen={sla.data?.window?.open ?? false}
                    />
                    <GroupBox title={t('tickets.notes')}>
                        {(notes.data ?? []).map((n) => (
                            <View key={n.id} style={{ paddingVertical: 6 }}>
                                <Text
                                    style={[
                                        systemType.footnote,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {[n.author?.name, time(n.created_at)]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </Text>
                                <Text
                                    style={[
                                        systemType.body,
                                        { color: colors.text },
                                    ]}
                                >
                                    {n.body}
                                </Text>
                            </View>
                        ))}
                    </GroupBox>
                    <TextField
                        testID="ticket-note"
                        label={t('tickets.addNote')}
                        value={note}
                        onChangeText={setNote}
                        maxLength={4000}
                        multiline
                    />
                    {problem ? <ErrorNotice title={problem} /> : null}
                    <SheetButton
                        testID="ticket-note-add"
                        label={t('tickets.addNote')}
                        disabled={!note.trim()}
                        loading={addNote.isPending}
                        onPress={() => {
                            setProblem(null);
                            addNote.mutate(note.trim(), {
                                onSuccess: () => {
                                    setNote('');
                                    toast.show(
                                        t('tickets.noteAdded'),
                                        'success',
                                    );
                                },
                                onError: (err) =>
                                    setProblem(errorMessage(t, err)),
                            });
                        }}
                    />
                </View>
            </ScrollBody>
        </>
    );
}
