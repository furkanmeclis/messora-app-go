import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useCallback } from 'react';

/**
 * Quick replies: saved answers, typed with "/" in the composer. The API
 * has no shared canned responses for members yet, so they live on the
 * device, per workspace (the composer says so).
 */

export type QuickReply = { id: string; shortcut: string; text: string };

const key = (ws: string) => `messora.quick-replies.${ws}`;

export function normalizeShortcut(s: string): string {
    return s
        .trim()
        .replace(/^\/+/, '')
        .toLocaleLowerCase('tr')
        .replace(/\s+/g, '-')
        .replace(/[^\p{L}\p{N}_-]/gu, '')
        .slice(0, 32);
}

export function parseQuickReplies(raw: string | null): QuickReply[] {
    if (!raw) return [];
    try {
        const v = JSON.parse(raw) as unknown;
        if (!Array.isArray(v)) return [];
        return v.filter(
            (r): r is QuickReply =>
                !!r &&
                typeof (r as QuickReply).id === 'string' &&
                typeof (r as QuickReply).shortcut === 'string' &&
                typeof (r as QuickReply).text === 'string',
        );
    } catch {
        return [];
    }
}

/** Adds or replaces (same id) a reply; shortcuts stay unique. */
export function upsertQuickReply(
    list: QuickReply[],
    r: QuickReply,
): QuickReply[] {
    const shortcut = normalizeShortcut(r.shortcut);
    const rest = list.filter((x) => x.id !== r.id && x.shortcut !== shortcut);
    return [...rest, { ...r, shortcut }].sort((a, b) =>
        a.shortcut.localeCompare(b.shortcut),
    );
}

/** "/hou" at the start of the composer → the query "hou". */
export function slashQuery(text: string): string | null {
    const m = /^\/([\p{L}\p{N}_-]*)$/u.exec(text);
    return m ? (m[1] ?? '').toLocaleLowerCase('tr') : null;
}

export function matchQuickReplies(
    list: QuickReply[],
    query: string,
): QuickReply[] {
    const q = query.toLocaleLowerCase('tr');
    return list.filter(
        (r) =>
            r.shortcut.startsWith(q) ||
            (q.length >= 2 && r.text.toLocaleLowerCase('tr').includes(q)),
    );
}

export function useQuickReplies(ws: string) {
    const queryClient = useQueryClient();
    const queryKey = ['local', ws, 'quick-replies'];
    const query = useQuery({
        queryKey,
        meta: { persist: false },
        staleTime: Infinity,
        queryFn: async () =>
            parseQuickReplies(await AsyncStorage.getItem(key(ws))),
    });
    const save = useCallback(
        async (next: QuickReply[]) => {
            queryClient.setQueryData(['local', ws, 'quick-replies'], next);
            await AsyncStorage.setItem(key(ws), JSON.stringify(next));
        },
        [queryClient, ws],
    );
    const list = query.data ?? [];
    return {
        list,
        upsert: (r: Omit<QuickReply, 'id'> & { id?: string }) =>
            save(
                upsertQuickReply(list, {
                    ...r,
                    id: r.id ?? Crypto.randomUUID(),
                }),
            ),
        remove: (id: string) => save(list.filter((r) => r.id !== id)),
    };
}
