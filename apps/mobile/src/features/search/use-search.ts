import AsyncStorage from '@react-native-async-storage/async-storage';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { ApiError, unwrap } from '@/api/client';
import { qk } from '@/api/keys';
import { wsKey } from '@/api/query';
import { contactLabel } from '@/features/contacts/label';
import { useT } from '@/i18n/i18n';
import { useApi, useCan } from '@/api/use-api';

import {
    addRecent,
    APP_TYPES,
    DEBOUNCE_MS,
    isSearchable,
    normalizeQuery,
    parseRecent,
    removeRecent,
    type SearchType,
} from './search-logic';

/** value, settled for `ms` (state is set from the timer, not the effect). */
export function useDebounced<T>(value: T, ms = DEBOUNCE_MS): T {
    const [settled, setSettled] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setSettled(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return settled;
}

/**
 * GET /search for a (debounced) query, over every kind of record or only
 * `types`; never persisted to the cache.
 */
export function useSearch(
    query: string,
    { types, limit = 5 }: { types?: SearchType[]; limit?: number } = {},
) {
    const { api, ws } = useApi();
    const q = normalizeQuery(query);
    return useQuery({
        queryKey: qk.search(ws.id, q, types?.join(',')),
        enabled: isSearchable(q),
        meta: { persist: false },
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        placeholderData: keepPreviousData,
        queryFn: async ({ signal }) => {
            const ask = async (kinds?: SearchType[]) =>
                (
                    await unwrap(
                        api.GET('/search', {
                            params: { query: { q, limit, types: kinds } },
                            // `types` is one comma-separated value.
                            querySerializer: {
                                array: { style: 'form', explode: false },
                            },
                            signal,
                        }),
                    )
                ).data;
            if (types) return ask(types);
            try {
                return await ask([...APP_TYPES]);
            } catch (err) {
                // A server older than the app refuses a kind it does not
                // know: it searches the ones it has.
                if (err instanceof ApiError && err.status === 422) return ask();
                throw err;
            }
        },
    });
}

const key = (wsId: string) => `messora.search.recent.${wsId}`;

/** The workspace's recent searches on this device. */
export function useRecentSearches(wsId: string) {
    const [list, setList] = useState<string[]>([]);
    useEffect(() => {
        let alive = true;
        AsyncStorage.getItem(key(wsId))
            .then((raw) => {
                if (alive) setList(parseRecent(raw));
            })
            .catch(() => undefined);
        return () => {
            alive = false;
        };
    }, [wsId]);
    const save = useCallback(
        (fn: (l: string[]) => string[]) =>
            setList((prev) => {
                const next = fn(prev);
                AsyncStorage.setItem(key(wsId), JSON.stringify(next)).catch(
                    () => undefined,
                );
                return next;
            }),
        [wsId],
    );
    return {
        recent: list,
        remember: useCallback(
            (q: string) => save((l) => addRecent(l, q)),
            [save],
        ),
        forget: useCallback(
            (q: string) => save((l) => removeRecent(l, q)),
            [save],
        ),
        clear: useCallback(() => save(() => []), [save]),
    };
}

export type LatestChat = { id: string; name: string; text: string };

/**
 * The newest open conversations, for the page before a search. Read once a
 * minute at most; without access to the inbox there are none.
 */
export function useLatestChats(): LatestChat[] {
    const { api, ws } = useApi();
    const t = useT();
    const can = useCan();
    const q = useQuery({
        queryKey: wsKey(ws.id, 'search', 'latest'),
        enabled: can('conversations.read'),
        staleTime: 60_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/conversations', {
                        params: { query: { status: 'open', limit: 5 } },
                    }),
                )
            ).data,
    });
    return (q.data ?? []).map((c) => ({
        id: c.id,
        name: contactLabel(t, c.contact),
        text: c.last_message?.body ?? '',
    }));
}
