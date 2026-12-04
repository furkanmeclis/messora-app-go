import AsyncStorage from '@react-native-async-storage/async-storage';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { unwrap } from '@/api/client';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';

import {
    addRecent,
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
        queryFn: async ({ signal }) =>
            (
                await unwrap(
                    api.GET('/search', {
                        params: { query: { q, limit, types } },
                        // `types` is one comma-separated value.
                        querySerializer: {
                            array: { style: 'form', explode: false },
                        },
                        signal,
                    }),
                )
            ).data,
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
