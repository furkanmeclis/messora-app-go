import { FlashList } from '@shopify/flash-list';
import { Search, WifiOff } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import {
    isSearchable,
    MIN_QUERY,
    normalizeQuery,
    orderGroups,
    type SearchHit,
    type SearchType,
    type Target,
} from '@/features/search/search-logic';
import { HitRow, LEAD, SectionTitle } from '@/features/search/search-screen';
import { useRecentSearches, useSearch } from '@/features/search/use-search';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { useOnline } from '@/ui/error-boundary';
import {
    CellSeparator,
    ChipBar,
    FilterChip,
    StateView,
    useBottomSpace,
} from '@/ui/kit';

/** The inbox's share of the global search, and all of it. */
const SCOPES = {
    chats: ['conversations', 'messages'],
    contacts: ['contacts'],
    everything: undefined,
} satisfies Record<string, SearchType[] | undefined>;
type Scope = keyof typeof SCOPES;

type Row =
    | { type: 'title'; key: string; title: string }
    | { type: 'hit'; key: string; hit: SearchHit; last: boolean };

/**
 * Search in the inbox: the global search (typo-tolerant, over names,
 * numbers and what was written) narrowed to conversations, without leaving
 * for the Search tab; a chip widens it. When the search engine cannot
 * answer, `fallback` (the list, filtered by name or number) does.
 */
export function InboxSearch({
    text,
    query,
    onOpen,
    fallback,
}: {
    text: string;
    /** The text once typing has paused. */
    query: string;
    onOpen: (target: Target) => void;
    fallback: ReactNode;
}) {
    const t = useT();
    const { ws } = useApi();
    const { colors, spacing } = useTheme();
    const bottom = useBottomSpace();
    const online = useOnline();
    const recent = useRecentSearches(ws.id);
    const [scope, setScope] = useState<Scope>('chats');
    const q = normalizeQuery(query);
    const search = useSearch(q, {
        types: SCOPES[scope],
        limit: scope === 'everything' ? 5 : 20,
    });
    const data = isSearchable(q) ? search.data : undefined;
    const rows = useMemo<Row[]>(() => {
        const out: Row[] = [];
        for (const g of data ? orderGroups(data.groups) : []) {
            // While a new chip loads, the answer before it is still here.
            if (SCOPES[scope] && !SCOPES[scope].includes(g.type as never))
                continue;
            const name = t(`search.groups.${g.type}` as MessageKey);
            out.push({
                type: 'title',
                key: `g:${g.type}`,
                title:
                    g.total > g.hits.length
                        ? `${name} · ${t('search.showing', { shown: g.hits.length, total: g.total })}`
                        : name,
            });
            g.hits.forEach((hit, i) =>
                out.push({
                    type: 'hit',
                    key: `${hit.type}:${hit.id}`,
                    hit,
                    last: i === g.hits.length - 1,
                }),
            );
        }
        return out;
    }, [data, scope, t]);
    const open = (target: Target) => {
        recent.remember(q);
        onOpen(target);
    };

    const chips = (
        <View style={{ backgroundColor: colors.background }}>
            <ChipBar label={t('inbox.chips.filters')}>
                {(Object.keys(SCOPES) as Scope[]).map((s) => (
                    <FilterChip
                        key={s}
                        testID={`inbox-search-${s}`}
                        label={t(`inbox.search.${s}`)}
                        selected={scope === s}
                        onPress={() => setScope(s)}
                    />
                ))}
            </ChipBar>
        </View>
    );
    // The engine is down (the database answers contacts only), or refused.
    if (
        scope === 'chats' &&
        online &&
        (data?.engine === 'database' || (!data && search.isError))
    )
        return fallback;

    let state: ReactNode = null;
    if (!isSearchable(text))
        state = (
            <StateView
                kind="empty"
                icon={Search}
                title={t('search.minChars', { count: MIN_QUERY })}
            />
        );
    else if (!data && !online)
        state = (
            <StateView
                kind="empty"
                icon={WifiOff}
                title={t('search.offlineTitle')}
                body={t('search.offlineBody')}
            />
        );
    else if (!data && search.isError)
        state = (
            <StateView kind="error" onRetry={() => void search.refetch()} />
        );
    else if (!data)
        state = <StateView kind="loading" label={t('search.searching')} />;
    else if (!rows.length)
        state = (
            <StateView
                kind="empty"
                icon={Search}
                title={t('search.noResults', { query: q })}
                body={
                    scope === 'everything'
                        ? t('search.noResultsBody')
                        : t('inbox.search.widen')
                }
                action={
                    scope === 'everything'
                        ? undefined
                        : {
                              label: t('inbox.search.everything'),
                              onPress: () => setScope('everything'),
                          }
                }
            />
        );
    return (
        <FlashList
            testID="inbox-search"
            data={state ? [] : rows}
            keyExtractor={(r) => r.key}
            getItemType={(r) => r.type}
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ paddingBottom: bottom }}
            ListHeaderComponent={chips}
            ListEmptyComponent={
                state ? <View style={{ minHeight: 320 }}>{state}</View> : null
            }
            renderItem={({ item: r }) =>
                r.type === 'title' ? (
                    <SectionTitle title={r.title} />
                ) : (
                    <>
                        <HitRow hit={r.hit} onOpen={open} />
                        {r.last ? null : (
                            <CellSeparator inset={spacing.lg + LEAD + 12} />
                        )}
                    </>
                )
            }
        />
    );
}
