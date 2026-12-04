import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { unwrap } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi, useCan } from '@/api/use-api';
import { templateKey } from '@/features/inbox/templates';

export const RECENT_MAX = 6;

type Ref = { name: string; language: string };

/** Most recent first, each template once. */
export function mergeRecent(...lists: (readonly string[])[]): string[] {
    return [...new Set(lists.flat())].slice(0, RECENT_MAX);
}

export function parseRecentTemplates(raw: string | null): string[] {
    try {
        const v: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(v)
            ? v
                  .filter((x): x is string => typeof x === 'string')
                  .slice(0, RECENT_MAX)
            : [];
    } catch {
        return [];
    }
}

const key = (wsId: string) => `messora.templates.recent.${wsId}`;

/**
 * The templates this person picked last on this device, then the ones the
 * workspace's latest campaigns used, as `templateKey`s (name and language).
 */
export function useRecentTemplates(enabled = true) {
    const { api, ws } = useApi();
    const can = useCan();
    const [mine, setMine] = useState<string[]>([]);
    useEffect(() => {
        if (!enabled) return;
        let alive = true;
        AsyncStorage.getItem(key(ws.id))
            .then((raw) => {
                if (alive) setMine(parseRecentTemplates(raw));
            })
            .catch(() => undefined);
        return () => {
            alive = false;
        };
    }, [ws.id, enabled]);
    const campaigns = useQuery({
        queryKey: wsKey(ws.id, 'campaigns', 'recent-templates'),
        enabled: enabled && can('campaigns.read'),
        staleTime: 5 * 60_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/campaigns', { params: { query: { limit: 20 } } }),
                )
            ).data.map((c) =>
                templateKey({
                    name: c.template_name,
                    language: c.template_language,
                }),
            ),
    });
    const remember = useCallback(
        (t: Ref) =>
            setMine((prev) => {
                const next = mergeRecent([templateKey(t)], prev);
                AsyncStorage.setItem(key(ws.id), JSON.stringify(next)).catch(
                    () => undefined,
                );
                return next;
            }),
        [ws.id],
    );
    return { recent: mergeRecent(mine, campaigns.data ?? []), remember };
}
