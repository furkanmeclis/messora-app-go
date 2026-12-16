import { beforeUppercase } from '@/i18n/text';
import { FlashList } from '@shopify/flash-list';
import { Stack, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
    Bot,
    CircleQuestionMark,
    Clock,
    Contact,
    ExternalLink,
    FileText,
    Folder,
    Images,
    LifeBuoy,
    ListFilter,
    Lock,
    Megaphone,
    MessageCircle,
    MessagesSquare,
    Phone,
    Puzzle,
    Search as SearchIcon,
    Tag,
    Tags,
    UserRound,
    Users,
    WandSparkles,
    WifiOff,
    Workflow,
    X,
    Zap,
    type LucideIcon,
} from 'lucide-react-native';
import { memo, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n, useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { ModuleTiles } from '@/navigation/module-tiles';
import type { ModuleKey } from '@/navigation/modules';
import { OfflineBanner, useOnline } from '@/ui/error-boundary';
import {
    Avatar,
    BoxRow,
    CellSeparator,
    ChipBar,
    ContextMenu,
    FilterChip,
    MAX_FONT_SCALE,
    READABLE_WIDTH,
    StateView,
    searchBarOptions,
    tabTitleOptions,
    systemType,
    useBottomSpace,
    type MenuItem,
} from '@/ui/kit';

import {
    hitActions,
    isSearchable,
    MIN_QUERY,
    normalizeQuery,
    orderGroups,
    splitHighlights,
    targetForHit,
    targetForPath,
    totalHits,
    webUrl,
    type QuickAction,
    type Range,
    type SearchHit,
    type SearchType,
    type Target,
} from './search-logic';
import {
    useDebounced,
    useLatestChats,
    useRecentSearches,
    useSearch,
    type LatestChat,
} from './use-search';

const ICONS: Partial<Record<SearchType, LucideIcon>> = {
    contacts: Contact,
    conversations: MessagesSquare,
    messages: MessageCircle,
    groups: Folder,
    segments: ListFilter,
    tags: Tags,
    campaigns: Megaphone,
    templates: FileText,
    quick_replies: Zap,
    automations: Workflow,
    automation_presets: WandSparkles,
    offers: Tag,
    ai_profiles: Bot,
    phone_numbers: Phone,
    users: Users,
    library: Images,
    extensions: Puzzle,
    support_tickets: LifeBuoy,
    help_articles: CircleQuestionMark,
};

export const LEAD = 36;

/** Text with the matched ranges in the accent colour and bold. */
function Highlighted({
    text,
    ranges,
    strong,
    lines,
}: {
    text: string;
    ranges: Range[];
    strong?: boolean;
    lines: number;
}) {
    const { colors } = useTheme();
    return (
        <Text
            numberOfLines={lines}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                strong ? systemType.body : systemType.subhead,
                { color: strong ? colors.text : colors.textMuted },
            ]}
        >
            {splitHighlights(text, ranges).map((s, i) =>
                s.match ? (
                    <Text
                        key={i}
                        style={{ color: colors.primary, fontWeight: '700' }}
                    >
                        {s.text}
                    </Text>
                ) : (
                    s.text
                ),
            )}
        </Text>
    );
}

/** A small round button at the end of a row (message, profile). */
function RowAction({
    icon: Icon,
    label,
    onPress,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    onPress: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            hitSlop={6}
            onPress={onPress}
            style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.primarySoft,
            }}
        >
            <Icon color={colors.onPrimarySoft} size={18} />
        </Pressable>
    );
}

export const HitRow = memo(function HitRow({
    hit,
    onOpen,
}: {
    hit: SearchHit;
    onOpen: (target: Target) => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const target = targetForHit(hit);
    const actions = hitActions(hit);
    const Icon = ICONS[hit.type] ?? SearchIcon;
    const person = hit.type === 'contacts' || hit.type === 'users';
    const menu: MenuItem[] = [
        {
            id: 'open',
            title:
                target.kind === 'web'
                    ? t('search.actions.web')
                    : t('common.open'),
            icon: target.kind === 'native' ? 'arrow.up.right' : 'safari',
        },
        ...actions.map((a) => ({
            id: a.key,
            title: t(`search.actions.${a.key}`),
            icon:
                a.key === 'message'
                    ? ('message' as const)
                    : ('person.crop.circle' as const),
        })),
    ];
    return (
        <ContextMenu
            items={menu}
            title={hit.title}
            onSelect={(id) =>
                onOpen(
                    id === 'open'
                        ? target
                        : (actions.find((a) => a.key === id)?.target ?? target),
                )
            }
        >
            {({ onLongPress }) => (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingRight: spacing.lg,
                        gap: spacing.sm,
                        backgroundColor: colors.background,
                    }}
                >
                    <Pressable
                        testID={`search-hit-${hit.type}`}
                        role="button"
                        accessibilityLabel={[hit.title, hit.subtitle]
                            .filter(Boolean)
                            .join(', ')}
                        accessibilityHint={
                            target.kind === 'web'
                                ? t('search.openWeb')
                                : undefined
                        }
                        onPress={() => onOpen(target)}
                        onLongPress={onLongPress}
                        delayLongPress={350}
                        android_ripple={{ color: colors.border }}
                        style={({ pressed }) => ({
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 12,
                            minHeight: 60,
                            paddingLeft: spacing.lg,
                            paddingVertical: 8,
                            opacity: pressed && Platform.OS === 'ios' ? 0.6 : 1,
                        })}
                    >
                        {person ? (
                            <Avatar name={hit.title || '?'} size={LEAD} />
                        ) : (
                            <View
                                style={{
                                    width: LEAD,
                                    height: LEAD,
                                    borderRadius: 8,
                                    backgroundColor: colors.primarySoft,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <Icon color={colors.onPrimarySoft} size={18} />
                            </View>
                        )}
                        <View style={{ flex: 1, gap: 2 }}>
                            <Highlighted
                                text={hit.title}
                                ranges={hit.highlights.title}
                                strong
                                lines={1}
                            />
                            {hit.subtitle ? (
                                <Highlighted
                                    text={hit.subtitle}
                                    ranges={hit.highlights.subtitle}
                                    lines={2}
                                />
                            ) : null}
                        </View>
                        {target.kind !== 'native' ? (
                            <ExternalLink color={colors.textMuted} size={16} />
                        ) : null}
                    </Pressable>
                    {actions.map((a) => (
                        <RowAction
                            key={a.key}
                            testID={`search-action-${a.key}`}
                            icon={
                                a.key === 'message' ? MessageCircle : UserRound
                            }
                            label={`${t(`search.actions.${a.key}`)}: ${hit.title}`}
                            onPress={() => onOpen(a.target)}
                        />
                    ))}
                </View>
            )}
        </ContextMenu>
    );
});

function QuickActions({
    actions,
    onOpen,
}: {
    actions: QuickAction[];
    onOpen: (target: Target) => void;
}) {
    const t = useT();
    const { colors } = useTheme();
    if (actions.length === 0) return null;
    return (
        <View>
            <SectionTitle title={t('search.quickActions')} />
            <ChipBar label={t('search.quickActions')}>
                {actions.map((a) => (
                    <FilterChip
                        key={a.key}
                        testID={`quick-action-${a.key}`}
                        label={
                            a.locked
                                ? `${a.title} · ${t('search.locked')}`
                                : a.title
                        }
                        trailing={
                            a.locked ? (
                                <Lock color={colors.textMuted} size={13} />
                            ) : (
                                <Zap color={colors.textMuted} size={13} />
                            )
                        }
                        onPress={
                            a.locked
                                ? undefined
                                : () => onOpen(targetForPath(a.url))
                        }
                    />
                ))}
            </ChipBar>
        </View>
    );
}

export function SectionTitle({
    title,
    right,
    first,
}: {
    title: string;
    right?: React.ReactNode;
    /** The first row of the page starts right under the search field. */
    first?: boolean;
}) {
    const { colors, spacing } = useTheme();
    const { locale } = useI18n();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: spacing.lg,
                paddingTop: first ? spacing.sm : spacing.lg,
                paddingBottom: spacing.xs,
                backgroundColor: colors.background,
            }}
        >
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    {
                        flex: 1,
                        color: colors.textMuted,
                        fontWeight: '600',
                        textTransform: 'uppercase',
                    },
                ]}
            >
                {beforeUppercase(title, locale)}
            </Text>
            {right}
        </View>
    );
}

function RecentRow({
    q,
    onPick,
    onRemove,
}: {
    q: string;
    onPick: () => void;
    onRemove: () => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingRight: spacing.sm,
            }}
        >
            <Pressable
                testID="recent-search"
                role="button"
                accessibilityLabel={q}
                onPress={onPick}
                android_ripple={{ color: colors.border }}
                style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    minHeight: 48,
                    paddingLeft: spacing.lg,
                }}
            >
                <Clock color={colors.textMuted} size={18} />
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.body, { color: colors.text, flex: 1 }]}
                >
                    {q}
                </Text>
            </Pressable>
            <Pressable
                role="button"
                accessibilityLabel={t('search.removeRecent', { query: q })}
                hitSlop={8}
                onPress={onRemove}
                style={{
                    width: 44,
                    height: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <X color={colors.textMuted} size={16} />
            </Pressable>
        </View>
    );
}

type Row =
    | { type: 'title'; key: string; title: string; clear?: boolean }
    | { type: 'recent'; key: string; q: string }
    | { type: 'count'; key: string; count: number }
    | { type: 'quick'; key: string; actions: QuickAction[] }
    | { type: 'hit'; key: string; hit: SearchHit; last: boolean }
    | { type: 'chat'; key: string; chat: LatestChat; last: boolean }
    | { type: 'tiles'; key: string };

/** Where the search page leads without typing anything. */
const TILES: ModuleKey[] = [
    'campaigns',
    'templates',
    'automations',
    'offers',
    'library',
    'agents',
    'analytics',
    'team',
    'support',
];

/**
 * Global search: the native header search bar on the search tab, results
 * grouped by kind with the matches highlighted, and quick actions. Before
 * anything is typed it offers the recent searches (kept on this device per
 * workspace), the latest conversations and the other parts of the app.
 */
export function SearchScreen() {
    const t = useT();
    const router = useRouter();
    const { ws } = useApi();
    const { colors, spacing } = useTheme();
    const bottom = useBottomSpace();
    const online = useOnline();
    const bar = useRef<SearchBarCommands>(null);
    const [text, setText] = useState('');
    const debounced = useDebounced(text);
    const query = normalizeQuery(debounced);
    const active = isSearchable(query);
    const search = useSearch(query);
    const recent = useRecentSearches(ws.id);
    const chats = useLatestChats();
    const data = active ? search.data : undefined;
    const groups = useMemo(
        () => (data ? orderGroups(data.groups) : []),
        [data],
    );

    const open = (target: Target) => {
        if (active) recent.remember(query);
        if (target.kind === 'native')
            router.push(target.href as never, { withAnchor: true });
        else
            void WebBrowser.openBrowserAsync(
                target.kind === 'site'
                    ? target.url
                    : webUrl(ws.origin, target.path),
            );
    };
    const pick = (q: string) => {
        bar.current?.setText(q);
        setText(q);
    };

    const rows = useMemo<Row[]>(() => {
        const out: Row[] = [];
        if (!normalizeQuery(text)) {
            if (recent.recent.length) {
                out.push({
                    type: 'title',
                    key: 'recent',
                    title: t('search.recent'),
                    clear: true,
                });
                for (const q of recent.recent.slice(0, 5))
                    out.push({ type: 'recent', key: `r:${q}`, q });
            }
            if (chats.length) {
                out.push({
                    type: 'title',
                    key: 'chats',
                    title: t('search.latest'),
                });
                chats.forEach((c, i) =>
                    out.push({
                        type: 'chat',
                        key: `c:${c.id}`,
                        chat: c,
                        last: i === chats.length - 1,
                    }),
                );
            }
            out.push({
                type: 'title',
                key: 'browse',
                title: t('search.browse'),
            });
            out.push({ type: 'tiles', key: 'tiles' });
            return out;
        }
        if (!data) return out;
        if (groups.length === 0 && data.quick_actions.length === 0) return out;
        out.push({ type: 'count', key: 'count', count: totalHits(groups) });
        if (data.quick_actions.length)
            out.push({
                type: 'quick',
                key: 'quick',
                actions: data.quick_actions,
            });
        for (const g of groups) {
            const name = t(`search.groups.${g.type}` as MessageKey);
            out.push({
                type: 'title',
                key: `g:${g.type}`,
                title:
                    g.total > g.hits.length
                        ? `${name} · ${t('search.showing', { shown: g.hits.length, total: g.total })}`
                        : name,
            });
            g.hits.forEach((h, i) =>
                out.push({
                    type: 'hit',
                    key: `${h.type}:${h.id}`,
                    hit: h,
                    last: i === g.hits.length - 1,
                }),
            );
        }
        return out;
    }, [text, recent.recent, chats, data, groups, t]);

    let state: React.ReactNode = null;
    if (!normalizeQuery(text)) {
        // The start page above is never empty.
    } else if (!isSearchable(text)) {
        state = (
            <StateView
                kind="empty"
                icon={SearchIcon}
                title={t('search.minChars', { count: MIN_QUERY })}
            />
        );
    } else if (!data && !online) {
        state = (
            <StateView
                kind="empty"
                icon={WifiOff}
                title={t('search.offlineTitle')}
                body={t('search.offlineBody')}
            />
        );
    } else if (!data && search.isError) {
        state = (
            <StateView
                kind="error"
                body={errorMessage(t, search.error)}
                onRetry={() => void search.refetch()}
            />
        );
    } else if (!data) {
        state = <StateView kind="loading" label={t('search.searching')} />;
    } else if (rows.length === 0) {
        state = (
            <StateView
                kind="empty"
                icon={SearchIcon}
                title={t('search.noResults', { query })}
                body={t('search.noResultsBody')}
            />
        );
    }

    return (
        <View
            testID="search-screen"
            style={{ flex: 1, backgroundColor: colors.background }}
        >
            <Stack.Screen
                options={{
                    ...tabTitleOptions(t('search.title')),
                    headerSearchBarOptions: {
                        ...searchBarOptions({
                            placeholder: t('search.placeholder'),
                            onChange: setText,
                        }),
                        ref: bar,
                        onSearchButtonPress: (e: {
                            nativeEvent: { text: string };
                        }) => {
                            if (isSearchable(e.nativeEvent.text))
                                recent.remember(e.nativeEvent.text);
                        },
                    },
                }}
            />
            <FlashList
                testID={state ? undefined : 'search-results'}
                data={state ? [] : rows}
                keyExtractor={(r) => r.key}
                getItemType={(r) => r.type}
                contentInsetAdjustmentBehavior="automatic"
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerStyle={{ paddingBottom: bottom }}
                ListHeaderComponent={<OfflineBanner />}
                ListEmptyComponent={
                    state ? (
                        <View style={{ minHeight: 360 }}>{state}</View>
                    ) : null
                }
                renderItem={({ item: r, index }) => {
                    let body: React.ReactNode;
                    if (r.type === 'title')
                        body = (
                            <SectionTitle
                                title={r.title}
                                first={index === 0}
                                right={
                                    r.clear ? (
                                        <Pressable
                                            testID="recent-clear"
                                            role="button"
                                            accessibilityLabel={t(
                                                'search.clearRecent',
                                            )}
                                            hitSlop={8}
                                            onPress={recent.clear}
                                        >
                                            <Text
                                                maxFontSizeMultiplier={
                                                    MAX_FONT_SCALE
                                                }
                                                style={[
                                                    systemType.subhead,
                                                    { color: colors.primary },
                                                ]}
                                            >
                                                {t('search.clearRecent')}
                                            </Text>
                                        </Pressable>
                                    ) : undefined
                                }
                            />
                        );
                    else if (r.type === 'recent')
                        body = (
                            <RecentRow
                                q={r.q}
                                onPick={() => pick(r.q)}
                                onRemove={() => recent.forget(r.q)}
                            />
                        );
                    else if (r.type === 'chat')
                        body = (
                            <>
                                <BoxRow
                                    testID={`search-chat-${r.chat.id}`}
                                    title={r.chat.name}
                                    titleLines={1}
                                    note={r.chat.text || undefined}
                                    noteLines={1}
                                    leading={
                                        <Avatar
                                            name={r.chat.name || '?'}
                                            size={LEAD}
                                        />
                                    }
                                    onPress={() =>
                                        router.push(
                                            `/inbox/${r.chat.id}` as never,
                                        )
                                    }
                                />
                                {r.last ? null : (
                                    <CellSeparator
                                        inset={spacing.lg + LEAD + 12}
                                    />
                                )}
                            </>
                        );
                    else if (r.type === 'tiles')
                        body = (
                            <View
                                style={{
                                    paddingHorizontal: spacing.lg,
                                    paddingTop: spacing.xs,
                                }}
                            >
                                <ModuleTiles keys={TILES} />
                            </View>
                        );
                    else if (r.type === 'count')
                        body = (
                            <Text
                                role="status"
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    {
                                        color: colors.textMuted,
                                        paddingHorizontal: spacing.lg,
                                        paddingTop: spacing.sm,
                                    },
                                ]}
                            >
                                {t('search.results', { count: r.count })}
                            </Text>
                        );
                    else if (r.type === 'quick')
                        body = (
                            <QuickActions actions={r.actions} onOpen={open} />
                        );
                    else
                        body = (
                            <>
                                <HitRow hit={r.hit} onOpen={open} />
                                {r.last ? null : (
                                    <CellSeparator
                                        inset={spacing.lg + LEAD + 12}
                                    />
                                )}
                            </>
                        );
                    return (
                        <View
                            style={{
                                width: '100%',
                                maxWidth: READABLE_WIDTH,
                                alignSelf: 'center',
                            }}
                        >
                            {body}
                        </View>
                    );
                }}
            />
        </View>
    );
}
