import { Stack, useRouter } from 'expo-router';
import {
    MessageSquarePlus,
    MessageSquareText,
    MessagesSquare,
    Settings2,
    Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { groupByDay, type DayGroup } from '@/features/notifications/model';
import { useRoutineOptions } from '@/features/routines/api';
import { useI18n } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    ActionMenu,
    Cell,
    ContextMenu,
    HeaderButton,
    MAX_FONT_SCALE,
    NativeList,
    NativeSheet,
    SheetButton,
    SheetIcon,
    systemType,
    TextField,
    SwipeCell,
    useToast,
    type MenuItem,
    type SwipeAction,
    hasLargeTitle,
} from '@/ui/kit';

import {
    useAssistantInfo,
    useAssistantThreads,
    useDeleteThread,
    useRenameThread,
} from './api';
import { AssistantChat, Suggestions, Unavailable } from './chat';
import { suggestionsFor, type AssistantThread } from './logic';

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
    const rename = useRenameThread();
    const [title, setTitle] = useState('');
    const [shown, setShown] = useState<string | null>(null);
    if (thread && shown !== thread.id) {
        setShown(thread.id);
        setTitle(thread.title);
    }
    const submit = () => {
        if (!thread || !title.trim()) return;
        rename.mutate(
            { id: thread.id, title: title.trim() },
            {
                onSuccess: () => {
                    toast.show(t('assistant.renamed'), 'success');
                    onClose();
                },
            },
        );
    };
    return (
        <NativeSheet
            visible={Boolean(thread)}
            onClose={() => {
                rename.reset();
                onClose();
            }}
            title={t('assistant.rename')}
            error={rename.isError ? errorMessage(t, rename.error) : null}
            action={{
                testID: 'assistant-rename-save',
                label: t('common.save'),
                loading: rename.isPending,
                disabled: !title.trim(),
                onPress: submit,
            }}
        >
            <TextField
                testID="assistant-rename-input"
                label={t('assistant.renameLabel')}
                value={title}
                maxLength={200}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={submit}
                onChangeText={setTitle}
            />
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
                            <SheetIcon
                                icon={MessageSquareText}
                                tone="neutral"
                            />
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
 * Ora's own work, its settings and its suggestions. Nothing on a server
 * from before them.
 */
function OraMenu() {
    const { t } = useI18n();
    const { colors } = useTheme();
    const router = useRouter();
    const can = useCan();
    if (!useRoutineOptions().data) return null;
    const items: MenuItem[] = [
        {
            id: '/assistant/routines',
            title: t('routines.title'),
            icon: 'clock',
        },
        ...(can('ai.manage')
            ? [
                  {
                      id: '/agents/suggestions',
                      title: t('routines.suggestions.title'),
                      icon: 'lightbulb' as const,
                  },
              ]
            : []),
        {
            id: '/assistant/settings',
            title: t('routines.personal.title'),
            icon: 'gearshape',
        },
    ];
    return (
        <ActionMenu
            testID="assistant-menu"
            label={t('routines.menu')}
            items={items}
            onSelect={(href) => router.push(href as never)}
        >
            <Settings2 color={colors.primary} size={22} />
        </ActionMenu>
    );
}

type ThreadListItem =
    | { kind: 'day'; day: DayGroup; first: boolean }
    | { kind: 'thread'; thread: AssistantThread };

function DayTitle({ title, first }: { title: string; first: boolean }) {
    const { colors, spacing } = useTheme();
    return (
        <Text
            role="heading"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType.footnote,
                {
                    color: colors.textMuted,
                    fontWeight: '600',
                    paddingHorizontal: spacing.lg,
                    paddingTop: first ? spacing.sm : spacing.lg,
                    paddingBottom: spacing.xs,
                },
            ]}
        >
            {title}
        </Text>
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
    const [now] = useState(() => new Date());
    // The chats of a day under its name.
    const rows = groupByDay(
        (threads.data ?? []).map((thread) => ({
            thread,
            updated_at: thread.last_message_at ?? thread.updated_at,
        })),
        now,
    ).flatMap((g, i): ThreadListItem[] => [
        { kind: 'day', day: g.group, first: i === 0 },
        ...g.items.map((x) => ({ kind: 'thread' as const, thread: x.thread })),
    ]);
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
                data={rows}
                keyExtractor={(r) => (r.kind === 'day' ? r.day : r.thread.id)}
                getItemType={(r) => r.kind}
                extraData={selectedId}
                header={header}
                separatorInset={null}
                empty={{
                    icon: MessagesSquare,
                    title: t('assistant.noThreads'),
                    body: t('assistant.noThreadsBody'),
                }}
                renderItem={({ item }) =>
                    item.kind === 'day' ? (
                        <DayTitle
                            title={t(`notifications.${item.day}`)}
                            first={item.first}
                        />
                    ) : (
                        <ThreadRow
                            item={item.thread}
                            selected={item.thread.id === selectedId}
                            onSelect={onSelect}
                            onRename={setRenaming}
                            onDelete={confirmDelete}
                        />
                    )
                }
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
                    {!split && info.data?.available ? (
                        <View style={{ padding: spacing.lg, gap: spacing.md }}>
                            <View style={{ gap: 2 }}>
                                <Text
                                    role="heading"
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.headline,
                                        { color: colors.text },
                                    ]}
                                >
                                    {t('assistant.ask.title')}
                                </Text>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.subhead,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {t('assistant.ask.body')}
                                </Text>
                            </View>
                            <Suggestions
                                keys={suggestionsFor(info.data.tools)}
                                onPick={(k) =>
                                    router.push(
                                        `/assistant/new?ask=${k}` as never,
                                    )
                                }
                            />
                            <SheetButton
                                testID="assistant-start"
                                icon={MessageSquarePlus}
                                label={t('assistant.ask.start')}
                                onPress={newChat}
                            />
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
                    headerLargeTitle: hasLargeTitle(t('assistant.title')),
                    headerRight: () => (
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: spacing.md,
                            }}
                        >
                            <OraMenu />
                            <HeaderButton
                                testID="assistant-new"
                                icon={MessageSquarePlus}
                                label={t('assistant.newChat')}
                                onPress={newChat}
                            />
                        </View>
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
