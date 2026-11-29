import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
    Bot,
    Clock,
    Contact,
    ExternalLink,
    FileText,
    Images,
    Lock,
    Megaphone,
    MessageCircle,
    MessagesSquare,
    Search as SearchIcon,
    Tag,
    UserRound,
    Users,
    Webhook,
    Workflow,
    X,
    Zap,
    type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { TextInput, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { minTouchTarget } from '@/design/tokens';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Avatar,
    Banner,
    Chip,
    ChipRow,
    EmptyState,
    ErrorState,
    IconButton,
    ListRow,
    OfflineBanner,
    PressableScale,
    Screen,
    Section,
    SkeletonRow,
    Text,
    useOnline,
} from '@/ui';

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
import { useDebounced, useRecentSearches, useSearch } from './use-search';

const ICONS: Record<SearchType, LucideIcon> = {
    contacts: Contact,
    conversations: MessagesSquare,
    messages: MessageCircle,
    campaigns: Megaphone,
    templates: FileText,
    automations: Workflow,
    offers: Tag,
    ai_profiles: Bot,
    webhooks: Webhook,
    users: Users,
    library: Images,
};

/** Text with the matched ranges in the accent colour and bold. */
function Highlighted({
    text,
    ranges,
    variant,
    color,
    lines,
}: {
    text: string;
    ranges: Range[];
    variant: 'bodyStrong' | 'caption';
    color: 'text' | 'textMuted';
    lines: number;
}) {
    const { colors } = useTheme();
    return (
        <Text variant={variant} color={color} numberOfLines={lines}>
            {splitHighlights(text, ranges).map((s, i) =>
                s.match ? (
                    <Text
                        key={i}
                        variant={variant}
                        style={{
                            color: colors.primary,
                            fontFamily: 'Inter_700Bold',
                        }}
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

function SearchBar({
    value,
    onChange,
    onSubmit,
}: {
    value: string;
    onChange: (v: string) => void;
    onSubmit: () => void;
}) {
    const t = useT();
    const { colors, radius, spacing, typography } = useTheme();
    const [focused, setFocused] = useState(false);
    const { maxScale, ...type } = typography.body;
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                minHeight: minTouchTarget + 4,
                paddingLeft: spacing.md,
                borderRadius: radius.xl,
                borderWidth: focused ? 2 : 1,
                borderColor: focused ? colors.focus : colors.borderStrong,
                backgroundColor: colors.surface,
            }}
        >
            <SearchIcon color={colors.textMuted} size={18} />
            <TextInput
                testID="search-input"
                accessibilityLabel={t('search.label')}
                placeholder={t('search.placeholder')}
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.primary}
                maxFontSizeMultiplier={maxScale}
                value={value}
                onChangeText={onChange}
                onSubmitEditing={onSubmit}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="never"
                maxLength={100}
                style={[
                    type,
                    { flex: 1, color: colors.text, paddingVertical: 10 },
                ]}
            />
            {value ? (
                <IconButton
                    testID="search-clear"
                    icon={X}
                    label={t('search.clear')}
                    tone="textMuted"
                    size={18}
                    onPress={() => onChange('')}
                />
            ) : null}
        </View>
    );
}

function HitRow({
    hit,
    onOpen,
}: {
    hit: SearchHit;
    onOpen: (target: Target) => void;
}) {
    const t = useT();
    const { colors, spacing, radius } = useTheme();
    const target = targetForHit(hit);
    const actions = hitActions(hit);
    const Icon = ICONS[hit.type] ?? SearchIcon;
    const person = hit.type === 'contacts' || hit.type === 'users';
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingRight: spacing.sm,
            }}
        >
            <PressableScale
                testID={`search-hit-${hit.type}`}
                role="button"
                pressedScale={0.99}
                accessibilityLabel={[hit.title, hit.subtitle]
                    .filter(Boolean)
                    .join(', ')}
                accessibilityHint={
                    target.kind === 'web' ? t('search.openWeb') : undefined
                }
                onPress={() => onOpen(target)}
                style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    minHeight: minTouchTarget + 12,
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.sm,
                    borderRadius: radius.lg,
                }}
            >
                {person ? (
                    <Avatar name={hit.title || '?'} size={36} />
                ) : (
                    <View
                        style={{
                            width: 36,
                            height: 36,
                            borderRadius: radius.md,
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
                        variant="bodyStrong"
                        color="text"
                        lines={1}
                    />
                    {hit.subtitle ? (
                        <Highlighted
                            text={hit.subtitle}
                            ranges={hit.highlights.subtitle}
                            variant="caption"
                            color="textMuted"
                            lines={2}
                        />
                    ) : null}
                </View>
                {target.kind === 'web' ? (
                    <ExternalLink color={colors.textMuted} size={16} />
                ) : null}
            </PressableScale>
            {actions.map((a) => (
                <IconButton
                    key={a.key}
                    testID={`search-action-${a.key}`}
                    icon={a.key === 'message' ? MessageCircle : UserRound}
                    tone="primary"
                    label={`${t(`search.actions.${a.key}`)}: ${hit.title}`}
                    onPress={() => onOpen(a.target)}
                />
            ))}
        </View>
    );
}

function QuickActions({
    actions,
    onOpen,
}: {
    actions: QuickAction[];
    onOpen: (target: Target) => void;
}) {
    const t = useT();
    if (actions.length === 0) return null;
    return (
        <View style={{ gap: 4, marginTop: 12 }}>
            <Text
                variant="overline"
                color="textMuted"
                style={{ paddingHorizontal: 20 }}
            >
                {t('search.quickActions')}
            </Text>
            <ChipRow>
                {actions.map((a) => (
                    <Chip
                        key={a.key}
                        testID={`quick-action-${a.key}`}
                        label={
                            a.locked
                                ? `${a.title} · ${t('search.locked')}`
                                : a.title
                        }
                        icon={a.locked ? Lock : Zap}
                        onPress={
                            a.locked
                                ? undefined
                                : () => onOpen(targetForPath(a.url))
                        }
                    />
                ))}
            </ChipRow>
        </View>
    );
}

/**
 * Global search: one field across the workspace, results grouped by kind
 * with the matches highlighted, quick actions, and recent searches kept on
 * this device per workspace.
 */
export function SearchScreen() {
    const t = useT();
    const router = useRouter();
    const { ws } = useApi();
    const { size } = useLayout();
    const { colors, spacing } = useTheme();
    const online = useOnline();
    const [text, setText] = useState('');
    const debounced = useDebounced(text);
    const query = normalizeQuery(debounced);
    const active = isSearchable(query);
    const search = useSearch(query);
    const recent = useRecentSearches(ws.id);
    const data = active ? search.data : undefined;
    const groups = data ? orderGroups(data.groups) : [];

    const open = (target: Target) => {
        if (active) recent.remember(query);
        if (target.kind === 'native') router.push(target.href as never);
        else void WebBrowser.openBrowserAsync(webUrl(ws.origin, target.path));
    };

    let body: ReactNode;
    if (!normalizeQuery(text)) {
        body =
            recent.recent.length > 0 ? (
                <Section title={t('search.recent')}>
                    {recent.recent.map((q) => (
                        <ListRow
                            key={q}
                            testID="recent-search"
                            title={q}
                            leading={
                                <Clock color={colors.textMuted} size={18} />
                            }
                            trailing={
                                <IconButton
                                    icon={X}
                                    size={16}
                                    tone="textMuted"
                                    label={t('search.removeRecent', {
                                        query: q,
                                    })}
                                    onPress={() => recent.forget(q)}
                                />
                            }
                            onPress={() => setText(q)}
                        />
                    ))}
                    <ListRow
                        testID="recent-clear"
                        title={t('search.clearRecent')}
                        onPress={recent.clear}
                    />
                </Section>
            ) : (
                <EmptyState
                    icon={SearchIcon}
                    title={t('search.hintTitle')}
                    body={t('search.hintBody')}
                />
            );
    } else if (!isSearchable(text)) {
        body = (
            <Text
                color="textMuted"
                align="center"
                style={{ marginTop: spacing.xl }}
            >
                {t('search.minChars', { count: MIN_QUERY })}
            </Text>
        );
    } else if (!data && !online) {
        body = (
            <View style={{ padding: spacing.lg }}>
                <Banner
                    tone="warning"
                    title={t('search.offlineTitle')}
                    body={t('search.offlineBody')}
                />
            </View>
        );
    } else if (!data && search.isError) {
        body = (
            <ErrorState
                body={errorMessage(t, search.error)}
                onRetry={() => void search.refetch()}
            />
        );
    } else if (!data) {
        body = (
            <View
                accessibilityLabel={t('search.searching')}
                style={{ paddingTop: spacing.md }}
            >
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
            </View>
        );
    } else if (groups.length === 0 && data.quick_actions.length === 0) {
        body = (
            <EmptyState
                icon={SearchIcon}
                title={t('search.noResults', { query })}
                body={t('search.noResultsBody')}
            />
        );
    } else {
        const count = totalHits(groups);
        body = (
            <View testID="search-results">
                <Text
                    variant="caption"
                    color="textMuted"
                    role="status"
                    style={{
                        paddingHorizontal: spacing.xl,
                        marginTop: spacing.sm,
                    }}
                >
                    {t('search.results', { count })}
                </Text>
                <QuickActions actions={data.quick_actions} onOpen={open} />
                {groups.map((g) => (
                    <Section
                        key={g.type}
                        title={
                            g.total > g.hits.length
                                ? `${t(`search.groups.${g.type}` as MessageKey)} · ${t('search.showing', { shown: g.hits.length, total: g.total })}`
                                : t(`search.groups.${g.type}` as MessageKey)
                        }
                    >
                        {g.hits.map((h) => (
                            <HitRow
                                key={`${h.type}:${h.id}`}
                                hit={h}
                                onOpen={open}
                            />
                        ))}
                    </Section>
                ))}
            </View>
        );
    }

    return (
        <Screen title={t('search.title')} testID="search-screen">
            <OfflineBanner />
            <View
                style={{
                    width: '100%',
                    maxWidth: size === 'compact' ? undefined : 760,
                    alignSelf: 'center',
                    flex: 1,
                }}
            >
                <View
                    style={{
                        paddingHorizontal: spacing.lg,
                        paddingTop: spacing.xs,
                    }}
                >
                    <SearchBar
                        value={text}
                        onChange={setText}
                        onSubmit={() => {
                            if (isSearchable(text)) recent.remember(text);
                        }}
                    />
                </View>
                {body}
            </View>
        </Screen>
    );
}
