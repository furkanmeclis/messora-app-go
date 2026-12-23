import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    ErrorNotice,
    Notice,
    NoticeAction,
    SheetButton,
    TextField,
    useToast,
} from '@/ui/kit';

import { useWriteToCustomer, type Ticket } from './api';

/**
 * Writes to the ticket's customer. Inside the 24-hour window as text;
 * outside it WhatsApp needs an approved template, which is sent from the
 * conversation (its template picker), opened from here.
 */
export function TicketCompose({
    ticket,
    windowOpen,
}: {
    ticket: Ticket;
    windowOpen: boolean;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const router = useRouter();
    const { spacing } = useTheme();
    const write = useWriteToCustomer(ticket.id);
    const [text, setText] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    if (!windowOpen)
        return (
            <Notice
                tone="warning"
                title={t('tickets.windowClosed')}
                action={
                    ticket.conversation_id ? (
                        <NoticeAction
                            label={t('tickets.chooseTemplate')}
                            onPress={() =>
                                router.push(`/inbox/${ticket.conversation_id}`)
                            }
                        />
                    ) : undefined
                }
            />
        );
    return (
        <View style={{ gap: spacing.sm }}>
            <TextField
                testID="ticket-write"
                label={t('tickets.write')}
                value={text}
                onChangeText={setText}
                maxLength={4096}
                multiline
            />
            {problem ? <ErrorNotice title={problem} /> : null}
            <SheetButton
                testID="ticket-send"
                label={t('tickets.send')}
                disabled={!text.trim()}
                loading={write.isPending}
                onPress={() => {
                    setProblem(null);
                    write.mutate(text.trim(), {
                        onSuccess: () => {
                            setText('');
                            toast.show(t('tickets.sent'), 'success');
                        },
                        onError: (err) => setProblem(errorMessage(t, err)),
                    });
                }}
            />
        </View>
    );
}
