import { Stack, useRouter } from 'expo-router';
import {
    MessageSquarePlus,
    MessagesSquare,
    Pencil,
    Search,
    SearchX,
    Settings2,
    Trash2,
    X,
} from 'lucide-react-native';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { groupByDay, type DayGroup } from '@/features/notifications/model';
import { useRoutineOptions } from '@/features/routines/api';
import { screenOf } from '@/features/routines/logic';
import { useI18n } from '@/i18n/i18n';
import { fold } from '@/i18n/text';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    ActionMenu,
    Cell,
    ContextMenu,
    HeaderButton,
    IconTap,
    MAX_FONT_SCALE,
    NativeList,
    NativeSheet,
    systemType,
    tabTitleOptions,
    TextField,
    SwipeCell,
    useConfirm,
    useToast,
    type MenuItem,
    type SwipeAction,
} from '@/ui/kit';

import {
    useAssistantInfo,
    useAssistantThreads,
    useDeleteThread,
    useRenameThread,
    useWaiting,
} from './api';
import { AssistantChat, Unavailable } from './chat';
import { Composer, FloatingLayer } from './composer';
import { handOver } from './first-message';
import { toolTitle } from './facts';
import { suggestionsFor, type AssistantThread } from './logic';
import { threadLook } from './look';
import type { OpenItem } from './newer';
import { OraLive } from './ora-icon';
import { BlockTitle, HueBox, WaitingCard } from './parts';
import { Suggestions } from './suggestions';

function threadTitle(th: AssistantThread, fallback: string) {
    return th.title.trim() || fallback;
}

/** Renames a chat in a native sheet. */
export function RenameSheet({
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
            icon={Pencil}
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

/** An open chat's icon and name in the bar. */
export function ChatTitle({
    thread,
    title,
}: {
    thread: AssistantThread;
    title: string;
}) {
    const { colors } = useTheme();
    const look = threadLook(thread);
    return (
        <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={title}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                maxWidth: 240,
            }}
        >
            <HueBox icon={look.icon} hue={look.hue} size={32} />
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={[
                    systemType.headline,
                    { color: colors.text, flexShrink: 1 },
                ]}
            >
                {title}
            </Text>
        </View>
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
    const look = threadLook(item);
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
                        leading={<HueBox icon={look.icon} hue={look.hue} />}
                        title={title}
                        strong={look.waiting}
                        accessories={
                            look.waiting ? (
                                <View
                                    testID={`assistant-waiting-${item.id}`}
                                    style={{
                                        width: 9,
                                        height: 9,
                                        borderRadius: 5,
                                        backgroundColor: colors.danger,
                                    }}
                                />
                            ) : null
                        }
                        subtitle={
                            look.waiting
                                ? t('assistant.waiting.title')
                                : undefined
                        }
                        meta={when}
                        selected={selected}
                        onPress={() => onSelect(item.id)}
                        onLongPress={onLongPress}
                        accessibilityLabel={[
                            title,
                            look.waiting ? t('assistant.waiting.title') : '',
                            when,
                        ]
                            .filter(Boolean)
                            .join(', ')}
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
    bottomExtra,
}: {
    selectedId?: string;
    onSelect: (id: string) => void;
    onDeleted: (id: string) => void;
    header?: React.ReactElement | null;
    /** Room under the last chat for the floating field. */
    bottomExtra?: number;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const threads = useAssistantThreads();
    const [now] = useState(() => new Date());
    // The words searched for; null while the field is closed.
    const [q, setQ] = useState<string | null>(null);
    const words = fold(q?.trim() ?? '');
    const found = (threads.data ?? []).filter(
        (th) =>
            !words ||
            fold(threadTitle(th, t('assistant.untitled'))).includes(words),
    );
    // The chats of a day under its name.
    const rows = groupByDay(
        found.map((thread) => ({
            thread,
            updated_at: thread.last_message_at ?? thread.updated_at,
        })),
        now,
    ).flatMap((g, i): ThreadListItem[] => [
        { kind: 'day', day: g.group, first: i === 0 },
        ...g.items.map((x) => ({ kind: 'thread' as const, thread: x.thread })),
    ]);
    const remove = useDeleteThread();
    const confirm = useConfirm();
    const [renaming, setRenaming] = useState<AssistantThread | null>(null);
    const confirmDelete = async (thread: AssistantThread) => {
        const sure = await confirm({
            title: t('assistant.removeTitle'),
            name: threadTitle(thread, t('assistant.untitled')),
            body: t('assistant.removeBody'),
            confirmLabel: t('assistant.remove'),
            deletes: true,
        });
        if (!sure) return;
        remove.mutate(thread.id, {
            onSuccess: () => {
                toast.show(t('assistant.removed'), 'success');
                onDeleted(thread.id);
            },
            onError: (e) => toast.show(errorMessage(t, e), 'error'),
        });
    };
    return (
        <>
            <NativeList
                testID="assistant-threads"
                query={threads}
                data={rows}
                keyExtractor={(r) => (r.kind === 'day' ? r.day : r.thread.id)}
                getItemType={(r) => r.kind}
                extraData={selectedId}
                header={
                    <View>
                        {header}
                        {threads.data?.length ? (
                            <View
                                style={{
                                    paddingHorizontal: spacing.lg,
                                    paddingTop: spacing.md,
                                    gap: spacing.sm,
                                }}
                            >
                                <BlockTitle title={t('assistant.chats')}>
                                    <IconTap
                                        testID="assistant-search"
                                        icon={q === null ? Search : X}
                                        label={t(
                                            q === null
                                                ? 'assistant.searchChats'
                                                : 'common.close',
                                        )}
                                        onPress={() =>
                                            setQ(q === null ? '' : null)
                                        }
                                    />
                                </BlockTitle>
                                {q === null ? null : (
                                    <TextInput
                                        testID="assistant-search-input"
                                        value={q}
                                        onChangeText={setQ}
                                        autoFocus
                                        autoCorrect={false}
                                        returnKeyType="search"
                                        placeholder={t('assistant.searchChats')}
                                        placeholderTextColor={colors.textMuted}
                                        accessibilityLabel={t(
                                            'assistant.searchChats',
                                        )}
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        selectionColor={colors.primary}
                                        cursorColor={colors.primary}
                                        style={[
                                            systemType.body,
                                            {
                                                minHeight: 44,
                                                color: colors.text,
                                                paddingHorizontal: 14,
                                                borderRadius: 14,
                                                backgroundColor:
                                                    colors.surfaceSunken,
                                            },
                                        ]}
                                    />
                                )}
                            </View>
                        ) : null}
                    </View>
                }
                separatorInset={null}
                bottomExtra={bottomExtra}
                keyboardDismissMode="on-drag"
                empty={
                    words
                        ? {
                              icon: SearchX,
                              title: t('assistant.noChatFound'),
                          }
                        : {
                              icon: MessagesSquare,
                              title: t('assistant.noThreads'),
                              body: t('assistant.noThreadsBody'),
                          }
                }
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
 * Ora's tab: what waits for the member, first questions, the chats, and
 * the message field floating over them, which starts a new chat. Wide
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
    const available = info.data?.available ?? false;
    const waiting = useWaiting(available && !split).data ?? [];
    // What floats over the chats: the message field.
    const [floating, setFloating] = useState(0);
    const list = (
        <ThreadList
            selectedId={split ? selected : undefined}
            bottomExtra={split ? 0 : floating}
            header={
                <View>
                    <OfflineBanner />
                    {!split && info.data ? (
                        <View style={{ padding: spacing.lg, gap: spacing.xl }}>
                            {available ? (
                                <>
                                    <Waiting items={waiting} />
                                    <Suggestions
                                        keys={suggestionsFor(info.data.tools)}
                                        onPick={(k) =>
                                            router.push(
                                                `/assistant/new?ask=${k}` as never,
                                            )
                                        }
                                    />
                                </>
                            ) : (
                                <Unavailable info={info.data} />
                            )}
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
                    ...tabTitleOptions(
                        t('assistant.title'),
                        <OraLive
                            state={
                                info.data && !available
                                    ? 'off'
                                    : waiting.some((x) => x.kind === 'approval')
                                      ? 'approval'
                                      : 'idle'
                            }
                            size={32}
                        />,
                    ),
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
                <>
                    {list}
                    {available ? (
                        <FloatingLayer
                            onSize={({ height }) => setFloating(height)}
                        >
                            <Composer
                                info={info.data}
                                onSend={(text, files) => {
                                    handOver({ text, files });
                                    router.push('/assistant/new' as never);
                                }}
                            />
                        </FloatingLayer>
                    ) : null}
                </>
            )}
        </View>
    );
}

const WAITS = ['approval', 'question', 'file'] as const;

/** What waits for the member: a change to approve, a question, a file. */
function Waiting({ items }: { items: OpenItem[] }) {
    const { t } = useI18n();
    const router = useRouter();
    const { spacing } = useTheme();
    const shown = WAITS.flatMap((kind) => {
        const x = items.find((i) => i.kind === kind && i.count > 0);
        return x ? [{ ...x, kind }] : [];
    });
    if (shown.length === 0) return null;
    return (
        <View style={{ gap: spacing.sm }}>
            {shown.map((x) => (
                <WaitingCard
                    key={x.kind}
                    testID={`assistant-waiting-${x.kind}`}
                    state={x.kind === 'file' ? 'done' : x.kind}
                    title={t(`assistant.waiting.${x.kind}`, { count: x.count })}
                    body={
                        [
                            x.tool ? toolTitle(t, { name: x.tool }) : '',
                            x.name?.trim(),
                        ]
                            .filter(Boolean)
                            .join(': ') || undefined
                    }
                    action={t(`assistant.waiting.open.${x.kind}`)}
                    onPress={() =>
                        router.push(
                            (x.thread_id && x.kind !== 'question'
                                ? `/assistant/${x.thread_id}`
                                : (screenOf(x.link) ?? '/assistant')) as never,
                        )
                    }
                />
            ))}
        </View>
    );
}
