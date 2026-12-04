import { useState } from 'react';
import { View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useMe, useUsers } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    ErrorNotice,
    FilterChip,
    Segmented,
    SheetButton,
    TextField,
    useToast,
} from '@/ui/kit';

import { useConversationAction } from './api';

/** Hands the conversation to a teammate, the team or the AI, with a note. */
export function HandoffForm({
    c,
    onDone,
}: {
    c: Schemas['Conversation'];
    onDone: () => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const { spacing } = useTheme();
    const me = useMe();
    const users = useUsers();
    const action = useConversationAction(c.id);
    const [to, setTo] = useState<'human' | 'ai'>('human');
    const [note, setNote] = useState('');
    const [assignee, setAssignee] = useState<string | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const send = () => {
        setProblem(null);
        action.mutate(
            { kind: 'handoff', to, assigneeId: assignee, note },
            {
                onSuccess: () => {
                    toast.show(t('inbox.actions.handedOff'), 'success');
                    onDone();
                },
                onError: (err) => setProblem(errorMessage(t, err)),
            },
        );
    };
    return (
        <View style={{ gap: spacing.lg }}>
            <Segmented
                label={t('inbox.actions.handoff')}
                value={to}
                onChange={setTo}
                options={[
                    { value: 'human', label: t('inbox.actions.handoffHuman') },
                    { value: 'ai', label: t('inbox.actions.handoffAi') },
                ]}
            />
            {to === 'human' ? (
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                >
                    <FilterChip
                        label={t('inbox.actions.handoffPool')}
                        selected={assignee === null}
                        onPress={() => setAssignee(null)}
                    />
                    {(users.data ?? [])
                        .filter((u) => u.id !== me.data?.user.id)
                        .map((u) => (
                            <FilterChip
                                key={u.id}
                                label={u.name}
                                selected={assignee === u.id}
                                onPress={() => setAssignee(u.id)}
                            />
                        ))}
                </View>
            ) : null}
            <TextField
                testID="handoff-note"
                label={t('inbox.actions.handoffNote')}
                optional
                counter
                value={note}
                onChangeText={setNote}
                maxLength={500}
                multiline
            />
            {problem ? <ErrorNotice title={problem} /> : null}
            <SheetButton
                testID="action-handoff-send"
                label={t('inbox.actions.handoff')}
                loading={action.isPending}
                onPress={send}
            />
        </View>
    );
}
