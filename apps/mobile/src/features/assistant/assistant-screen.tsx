import { Stack, useRouter } from 'expo-router';
import {
    MessageSquarePlus,
    MessagesSquare,
    Sparkles,
    Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    Cell,
    CELL_INSET,
    ContextMenu,
    HeaderButton,
    NativeList,
    NativeSheet,
    SheetButton,
    SheetField,
    SwipeCell,
    useToast,
    type MenuItem,
    type SwipeAction,
} from '@/ui/kit';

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

/** Renames a chat in a native sheet. */
function RenameSheet({
    thread,
    onClose,
}: {
    thread: AssistantThread | null;
    onClose: () => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const { spacing } = useTheme();
    const rename = useRenameThread();
    const [title, setTitle] = useState('');
    const [shown, setShown] = useState<string | null>(null);
    if (thread && shown !== thread.id) {
        setShown(thread.id);
        setTitle(thread.title);
    }
    const submit = () =>
        thread &&
        title.trim() &&
        rename.mutate(
            { id: thread.id, title: title.trim() },
            {
                onSuccess: () => {
                    toast.show(t('assistant.renamed'), 'success');
                    onClose();
                },
                onError: (e) => toast.show(errorMessage(t, e), 'error'),
            },
        );
    return (
        <NativeSheet
            visible={Boolean(thread)}
            onClose={onClose}
            title={t('assistant.rename')}
        >
            <View style={{ gap: spacing.md, paddingHorizontal: spacing.lg }}>
                <SheetField
                    testID="assistant-rename-input"
                    label={t('assistant.renameLabel')}
                    value={title}
                    maxLength={200}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={submit}
                    onChangeText={setTitle}
                />
                <SheetButton
                    testID="assistant-rename-save"
                    label={t('assistant.rename')}
                    loading={rename.isPending}
                    disabled={!title.trim()}
                    onPress={submit}
                />
            </View>
        </NativeSheet>
    );
}

function ThreadRow({
    item,
    selected,
    onSelect,
    onRename,
    onDelete,
}: {
    item: AssistantThread;
    selected: boolean;
    onSelect: (id: string) => void;
    onRename: (th: AssistantThread) => void;
    onDelete: (th: AssistantThread) => void;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const title = threadTitle(item, t('assistant.untitled'));
    const when = formatWhen(item.last_message_at ?? item.updated_at, intl);
    const trailing: SwipeAction[] = [
        {
            key: 'delete',
            label: t('assistant.remove'),
            icon: Trash2,
            color: colors.danger,
            onPress: () => onDelete(item),
        },
    ];
    const menu: MenuItem[] = [
        { id: 'rename', title: t('assistant.rename'), icon: 'pencil' },
        {
            id: 'delete',
            title: t('assistant.remove'),
            icon: 'trash',
            destructive: true,
        },
    ];
    return (
        <SwipeCell trailing={trailing}>
            <ContextMenu
                items={menu}
                title={title}
                onSelect={(id) =>
                    id === 'rename' ? onRename(item) : onDelete(item)
                }
            >
                {({ onLongPress }) => (
                    <Cell
                        testID={`assistant-thread-${item.id}`}
                        leading={
                            <View
                                style={{
                                    width: 52,
                                    height: 52,
                                    borderRadius: 26,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: colors.primarySoft,
                                }}
                            >
                                <Sparkles color={colors.primary} size={22} />
                            </View>
                        }
                        title={title}
                        meta={when}
                        selected={selected}
                        onPress={() => onSelect(item.id)}
                        onLongPress={onLongPress}
                        accessibilityLabel={`${title}, ${when}`}
                        accessibilityActions={[
                            { name: 'rename', label: t('assistant.rename') },
                            { name: 'delete', label: t('assistant.remove') },
                        ]}
                        onAccessibilityAction={(e) =>
                            e.nativeEvent.actionName === 'rename'
                                ? onRename(item)
                                : onDelete(item)
                        }
                    />
                )}
            </ContextMenu>
        </SwipeCell>
    );
}

/**
 * The member's chats, newest first: swipe left or long press to rename
 * or delete one.
 */
export function ThreadList({
    selectedId,
    onSelect,
    onDeleted,
    header,
}: {
    selectedId?: string;
    onSelect: (id: string) => void;
    onDeleted: (id: string) => void;
    header?: React.ReactElement | null;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const threads = useAssistantThreads();
    const remove = useDeleteThread();
    const [renaming, setRenaming] = useState<AssistantThread | null>(null);
    const confirmDelete = (thread: AssistantThread) =>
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
                        },
                        onError: (e) => toast.show(errorMessage(t, e), 'error'),
                    }),
            },
        ]);
    return (
        <>
            <NativeList
                testID="assistant-threads"
                query={threads}
                data={threads.data ?? []}
                keyExtractor={(th) => th.id}
                extraData={selectedId}
                header={header}
                separatorInset={CELL_INSET}
                empty={{
                    icon: MessagesSquare,
                    title: t('assistant.noThreads'),
                    body: t('assistant.noThreadsBody'),
                }}
                renderItem={({ item }) => (
                    <ThreadRow
                        item={item}
                        selected={item.id === selectedId}
                        onSelect={onSelect}
                        onRename={setRenaming}
                        onDelete={confirmDelete}
                    />
                )}
            />
            <RenameSheet thread={renaming} onClose={() => setRenaming(null)} />
        </>
    );
}

/**
 * The assistant module under a large native title with the new-chat
 * button. Phones list the chats and push one (or a new chat); wide
 * windows keep the chats and the open chat side by side.
 */
export function AssistantScreen({ initialId }: { initialId?: string }) {
    const { t } = useI18n();
    const router = useRouter();
    const { colors, spacing } = useTheme();
    const { split, listWidth } = useLayout();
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
    const list = (
        <ThreadList
            selectedId={split ? selected : undefined}
            header={
                <View>
                    <OfflineBanner />
                    {!split && info.data && !info.data.available ? (
                        <View style={{ padding: spacing.md }}>
                            <Unavailable info={info.data} />
                        </View>
                    ) : null}
                </View>
            }
            onSelect={(id) =>
                split ? open(id) : router.push(`/assistant/${id}` as never)
            }
            onDeleted={(id) => id === selected && open(undefined)}
        />
    );
    return (
        <View testID="assistant-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('assistant.title'),
                    headerLargeTitle: Platform.OS === 'ios',
                    headerRight: () => (
                        <HeaderButton
                            testID="assistant-new"
                            icon={MessageSquarePlus}
                            label={t('assistant.newChat')}
                            onPress={newChat}
                        />
                    ),
                }}
            />
            {split ? (
                <View style={{ flex: 1, flexDirection: 'row' }}>
                    <View
                        style={{
                            width: listWidth,
                            borderRightWidth: 1,
                            borderRightColor: colors.border,
                        }}
                    >
                        {list}
                    </View>
                    <View style={{ flex: 1 }}>
                        <AssistantChat
                            key={chatKey}
                            threadId={selected}
                            onThreadCreated={setSelected}
                        />
                    </View>
                </View>
            ) : (
                list
            )}
        </View>
    );
}
