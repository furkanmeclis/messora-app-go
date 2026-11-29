import { useRouter } from 'expo-router';
import {
    Ellipsis,
    MessageSquarePlus,
    MessagesSquare,
    Pencil,
    Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, FlatList, RefreshControl, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Button,
    EmptyState,
    ErrorState,
    IconButton,
    ListRow,
    LoadingState,
    OfflineBanner,
    Screen,
    Sheet,
    SplitView,
    TextField,
    useToast,
} from '@/ui';

import {
    useAssistantInfo,
    useAssistantThreads,
    useDeleteThread,
    useRenameThread,
} from './api';
import { AssistantChat, Unavailable } from './chat';
import type { AssistantThread } from './logic';

function threadTitle(th: AssistantThread, fallback: string) {
    return th.title.trim() || fallback;
}

/** Rename or delete a chat. */
function ThreadActions({
    thread,
    onClose,
    onDeleted,
}: {
    thread: AssistantThread | null;
    onClose: () => void;
    onDeleted: (id: string) => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const { spacing } = useTheme();
    const rename = useRenameThread();
    const remove = useDeleteThread();
    const [title, setTitle] = useState('');
    const [shown, setShown] = useState<string | null>(null);
    if (thread && shown !== thread.id) {
        setShown(thread.id);
        setTitle(thread.title);
    }
    const confirmDelete = () => {
        if (!thread) return;
        Alert.alert(t('assistant.removeTitle'), t('assistant.removeBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
                text: t('assistant.remove'),
                style: 'destructive',
                onPress: () =>
                    remove.mutate(thread.id, {
                        onSuccess: () => {
                            toast.show(t('assistant.removed'), 'success');
                            onDeleted(thread.id);
                            onClose();
                        },
                        onError: (e) => toast.show(errorMessage(t, e), 'error'),
                    }),
            },
        ]);
    };
    return (
        <Sheet
            visible={Boolean(thread)}
            onClose={onClose}
            title={t('assistant.chatActions')}
        >
            <View style={{ gap: spacing.md }}>
                <TextField
                    testID="assistant-rename-input"
                    label={t('assistant.renameLabel')}
                    value={title}
                    maxLength={200}
                    onChangeText={setTitle}
                />
                <Button
                    icon={Pencil}
                    label={t('assistant.rename')}
                    loading={rename.isPending}
                    disabled={!title.trim()}
                    onPress={() =>
                        thread &&
                        rename.mutate(
                            { id: thread.id, title: title.trim() },
                            {
                                onSuccess: () => {
                                    toast.show(
                                        t('assistant.renamed'),
                                        'success',
                                    );
                                    onClose();
                                },
                                onError: (e) =>
                                    toast.show(errorMessage(t, e), 'error'),
                            },
                        )
                    }
                />
                <Button
                    testID="assistant-delete"
                    variant="danger"
                    icon={Trash2}
                    label={t('assistant.remove')}
                    loading={remove.isPending}
                    onPress={confirmDelete}
                />
            </View>
        </Sheet>
    );
}

/** The member's chats, newest first. */
export function ThreadList({
    selectedId,
    onSelect,
    onDeleted,
}: {
    selectedId?: string;
    onSelect: (id: string) => void;
    onDeleted: (id: string) => void;
}) {
    const { t, intl } = useI18n();
    const threads = useAssistantThreads();
    const [menu, setMenu] = useState<AssistantThread | null>(null);
    if (threads.isPending) return <LoadingState />;
    if (threads.isError && !threads.data)
        return (
            <ErrorState
                body={errorMessage(t, threads.error)}
                onRetry={() => void threads.refetch()}
            />
        );
    return (
        <>
            <FlatList
                testID="assistant-threads"
                data={threads.data ?? []}
                keyExtractor={(th) => th.id}
                refreshControl={
                    <RefreshControl
                        refreshing={threads.isRefetching}
                        onRefresh={() => void threads.refetch()}
                    />
                }
                ListEmptyComponent={
                    <EmptyState
                        icon={MessagesSquare}
                        title={t('assistant.noThreads')}
                        body={t('assistant.noThreadsBody')}
                    />
                }
                renderItem={({ item }) => (
                    <ListRow
                        testID={`assistant-thread-${item.id}`}
                        title={threadTitle(item, t('assistant.untitled'))}
                        subtitle={formatWhen(
                            item.last_message_at ?? item.updated_at,
                            intl,
                        )}
                        selected={item.id === selectedId}
                        onPress={() => onSelect(item.id)}
                        trailing={
                            <IconButton
                                icon={Ellipsis}
                                label={t('assistant.chatActions')}
                                tone="textMuted"
                                onPress={() => setMenu(item)}
                            />
                        }
                    />
                )}
            />
            <ThreadActions
                thread={menu}
                onClose={() => setMenu(null)}
                onDeleted={onDeleted}
            />
        </>
    );
}

/**
 * The assistant module. Phones list the chats and push one (or a new chat);
 * wide windows keep the chats and the open chat side by side.
 */
export function AssistantScreen({ initialId }: { initialId?: string }) {
    const { t } = useI18n();
    const router = useRouter();
    const { split } = useLayout();
    const { spacing } = useTheme();
    const info = useAssistantInfo();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    // The chat pane's key changes only when the member picks a chat or a
    // new one: a new chat that gets its id keeps streaming in place.
    const [chatKey, setChatKey] = useState(initialId ?? 'new-0');
    const open = (id: string | undefined) => {
        setSelected(id);
        setChatKey(id ?? `new-${Date.now()}`);
    };
    const newChat = () => {
        if (split) open(undefined);
        else router.push('/assistant/new' as never);
    };
    return (
        <Screen
            testID="assistant-screen"
            title={t('assistant.title')}
            subtitle={split ? undefined : t('assistant.threads')}
            scroll={false}
            actions={
                <IconButton
                    testID="assistant-new"
                    icon={MessageSquarePlus}
                    label={t('assistant.newChat')}
                    tone="primary"
                    onPress={newChat}
                />
            }
        >
            <OfflineBanner />
            {!split && info.data && !info.data.available ? (
                <View style={{ padding: spacing.md }}>
                    <Unavailable info={info.data} />
                </View>
            ) : null}
            <View style={{ flex: 1 }}>
                <SplitView
                    list={
                        <ThreadList
                            selectedId={split ? selected : undefined}
                            onSelect={(id) =>
                                split
                                    ? open(id)
                                    : router.push(`/assistant/${id}` as never)
                            }
                            onDeleted={(id) =>
                                id === selected && open(undefined)
                            }
                        />
                    }
                    detail={
                        <AssistantChat
                            key={chatKey}
                            threadId={selected}
                            onThreadCreated={setSelected}
                        />
                    }
                />
            </View>
        </Screen>
    );
}
