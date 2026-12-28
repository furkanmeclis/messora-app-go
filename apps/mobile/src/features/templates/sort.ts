import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useSyncExternalStore } from 'react';

import type { Schemas } from '@/api/client';
import { useMe } from '@/api/use-api';

/** Orders of a template list; the first one is what everybody starts with. */
export const TEMPLATE_SORTS = ['newest', 'used', 'name'] as const;
export type TemplateSort = (typeof TEMPLATE_SORTS)[number];

type Sortable = Pick<
    Schemas['Template'],
    'name' | 'language' | 'newest_at' | 'last_used_at'
>;

// Missing on a server before 1.0.3.
const time = (iso?: string | null) => (iso ? Date.parse(iso) || 0 : 0);

const byName = (a: Sortable, b: Sortable) =>
    a.name.localeCompare(b.name, 'en', { numeric: true }) ||
    a.language.localeCompare(b.language);

const byNewest = (a: Sortable, b: Sortable) =>
    time(b.newest_at) - time(a.newest_at) || byName(a, b);

/**
 * The templates in this order, as the panel sorts them
 * (apps/web/src/lib/template-sort.ts); ones never used come after the used
 * ones.
 */
export function sortTemplates<T extends Sortable>(
    list: readonly T[],
    sort: TemplateSort,
): T[] {
    return [...list].sort(
        sort === 'name'
            ? byName
            : sort === 'used'
              ? (a, b) =>
                    time(b.last_used_at) - time(a.last_used_at) ||
                    byNewest(a, b)
              : byNewest,
    );
}

const key = (userId: string) => `messora.templates.sort.${userId}`;

/** What is chosen, by person: every list on the screen shows the same. */
const chosen = new Map<string, TemplateSort>();
const read = new Set<string>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

function load(userId: string) {
    if (read.has(userId)) return;
    read.add(userId);
    AsyncStorage.getItem(key(userId))
        .then((raw) => {
            const kept = TEMPLATE_SORTS.find((s) => s === raw);
            // A choice made in the meantime wins.
            if (!kept || chosen.has(userId)) return;
            chosen.set(userId, kept);
            changed();
        })
        .catch(() => undefined);
}

/** The person's order of templates, kept on this device. */
export function useTemplateSort(): [TemplateSort, (s: TemplateSort) => void] {
    const userId = useMe().data?.user.id ?? '';
    const subscribe = useCallback(
        (onChange: () => void) => {
            listeners.add(onChange);
            if (userId) load(userId);
            return () => listeners.delete(onChange);
        },
        [userId],
    );
    const sort = useSyncExternalStore(
        subscribe,
        () => chosen.get(userId) ?? 'newest',
    );
    const set = useCallback(
        (next: TemplateSort) => {
            chosen.set(userId, next);
            changed();
            if (userId)
                AsyncStorage.setItem(key(userId), next).catch(() => undefined);
        },
        [userId],
    );
    return [sort, set];
}
