import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import type { Schemas } from '@/api/client';
import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { applyConversation } from '@/features/inbox/api';
import {
    purgeConversation,
    visibleAfterEvent,
} from '@/features/inbox/list-logic';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    ErrorNotice,
    FilterChip,
    SheetButton,
    TextField,
    useToast,
} from '@/ui/kit';

import { useDepartmentPresence, useDepartmentsMode, useTransfer } from './api';
import { transferErrorCode, transferErrorKey } from './transfer-logic';

const DOT: Record<string, string> = {
    available: '🟢',
    busy: '🔴',
    break: '🟡',
    offline: '⚪',
};

/**
 * Transfers the conversation to another department, optionally to one of
 * its members (with their status), with a note. Shows the API's real
 * result; when the conversation leaves my scope it leaves the device.
 */
export function TransferForm({
    c,
    onDone,
}: {
    c: Schemas['Conversation'];
    onDone: () => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const { spacing } = useTheme();
    const { ws } = useApi();
    const queryClient = useQueryClient();
    const mode = useDepartmentsMode();
    const transfer = useTransfer(c.id);
    const [department, setDepartment] = useState<string | undefined>();
    const [assignee, setAssignee] = useState<string | undefined>();
    const [note, setNote] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const presence = useDepartmentPresence(department);
    const targets = (mode?.departments ?? []).filter(
        (d) => d.id !== c.department?.id,
    );
    const send = () => {
        if (!department) return;
        setProblem(null);
        transfer.mutate(
            {
                department_id: department,
                ...(assignee ? { assignee_id: assignee } : {}),
                ...(note.trim() ? { note: note.trim() } : {}),
            },
            {
                onSuccess: (res) => {
                    const moved = res.conversation;
                    const name =
                        targets.find((d) => d.id === department)?.name ?? '';
                    toast.show(
                        t('departments.transfer.done', { name }),
                        'success',
                    );
                    if (
                        mode &&
                        !visibleAfterEvent(
                            { id: moved.id },
                            {
                                conversation_id: moved.id,
                                department_id: moved.department?.id ?? null,
                                assignee_id: moved.assignee?.id ?? null,
                                routing_state: moved.routing_state ?? 'none',
                            },
                            mode.me,
                        ) &&
                        moved.access !== 'read_only'
                    )
                        purgeConversation(queryClient, ws.id, moved.id);
                    else applyConversation(queryClient, ws.id, moved);
                    onDone();
                },
                onError: (err) =>
                    setProblem(
                        err instanceof ApiError
                            ? t(transferErrorKey(transferErrorCode(err)))
                            : errorMessage(t, err),
                    ),
            },
        );
    };
    return (
        <View style={{ gap: spacing.lg }}>
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.sm,
                }}
                accessibilityLabel={t('departments.transfer.department')}
            >
                {targets.map((d) => (
                    <FilterChip
                        key={d.id}
                        testID={`transfer-department-${d.code}`}
                        label={d.name}
                        selected={department === d.id}
                        onPress={() => {
                            setDepartment(d.id);
                            setAssignee(undefined);
                        }}
                    />
                ))}
            </View>
            {department ? (
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                    accessibilityLabel={t('departments.transfer.person')}
                >
                    <FilterChip
                        label={t('departments.transfer.anyone')}
                        selected={!assignee}
                        onPress={() => setAssignee(undefined)}
                    />
                    {(presence.data ?? []).map((m) => (
                        <FilterChip
                            key={m.user_id}
                            label={`${DOT[m.status] ?? ''} ${m.name}`}
                            selected={assignee === m.user_id}
                            onPress={() => setAssignee(m.user_id)}
                        />
                    ))}
                </View>
            ) : null}
            <TextField
                testID="transfer-note"
                label={t('departments.transfer.note')}
                optional
                counter
                value={note}
                onChangeText={setNote}
                maxLength={2000}
                multiline
            />
            {problem ? <ErrorNotice title={problem} /> : null}
            <SheetButton
                testID="action-transfer-send"
                label={t('departments.transfer.submit')}
                disabled={!department}
                loading={transfer.isPending}
                onPress={send}
            />
        </View>
    );
}
