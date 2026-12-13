import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/api/errors';
import {
    unwrap,
    unwrapEmpty,
    type ApiClient,
    type Schemas,
} from '@/api/client';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';

/**
 * Quick replies: answers the whole team types with "/" in the composer.
 * They live on the server (GET /quick-replies), shared with the panel;
 * owners, admins and managers edit them. Older app versions kept them on
 * the device, per workspace: those are offered for upload once.
 */

export type QuickReply = Schemas['QuickReply'];

export function normalizeShortcut(s: string): string {
    return s
        .trim()
        .replace(/^\/+/, '')
        .toLocaleLowerCase('tr')
        .replace(/\s+/g, '-')
        .replace(/[^\p{L}\p{N}_-]/gu, '')
        .slice(0, 32);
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
            (q.length >= 2 && r.body.toLocaleLowerCase('tr').includes(q)),
    );
}

const VARIABLE = /\{\{\s*(contact|agent)\.name\s*\}\}/g;

/**
 * Fills {{contact.name}} and {{agent.name}} (the server's rules: a missing
 * name is nothing, the result is trimmed).
 */
export function renderQuickReply(
    body: string,
    contactName: string,
    agentName: string,
): string {
    return body
        .replace(VARIABLE, (_m, who: string) =>
            (who === 'contact' ? contactName : agentName).trim(),
        )
        .trim();
}

export async function fetchQuickReplies(api: ApiClient): Promise<QuickReply[]> {
    return (await unwrap(api.GET('/quick-replies'))).data;
}

// ── The device's own replies (before the team's) ─────────────────────────────

type DeviceReply = { id: string; shortcut: string; text: string };

const deviceKey = (ws: string) => `messora.quick-replies.${ws}`;
const doneKey = (ws: string) => `messora.quick-replies.offer-done.${ws}`;

function parseDevice(raw: string | null): DeviceReply[] {
    if (!raw) return [];
    try {
        const v = JSON.parse(raw) as unknown;
        if (!Array.isArray(v)) return [];
        return v.filter(
            (r): r is DeviceReply =>
                !!r &&
                typeof (r as DeviceReply).id === 'string' &&
                typeof (r as DeviceReply).shortcut === 'string' &&
                typeof (r as DeviceReply).text === 'string',
        );
    } catch {
        return [];
    }
}

/**
 * The device's replies the team does not have yet, by shortcut; empty once
 * the offer ran (uploaded or dismissed) or when there is nothing to offer.
 */
export async function offerDeviceReplies(
    ws: string,
    team: QuickReply[],
): Promise<DeviceReply[]> {
    if ((await AsyncStorage.getItem(doneKey(ws))) !== null) return [];
    const taken = new Set(team.map((r) => r.shortcut.toLocaleLowerCase('tr')));
    return parseDevice(await AsyncStorage.getItem(deviceKey(ws)))
        .map((r) => ({ ...r, shortcut: normalizeShortcut(r.shortcut) }))
        .filter((r) => r.shortcut && r.text.trim() && !taken.has(r.shortcut))
        .sort((a, b) => a.shortcut.localeCompare(b.shortcut));
}

/** "Not now": the offer has run and is not shown again. */
export async function dismissDeviceOffer(ws: string): Promise<void> {
    await AsyncStorage.setItem(doneKey(ws), new Date().toISOString());
}

/**
 * Uploads the offered replies one by one (a shortcut the team already has
 * is skipped). Done: the offer is marked as run and the device copy is
 * cleared. A failure leaves everything as it was, so the offer returns.
 */
export async function uploadDeviceReplies(
    api: ApiClient,
    ws: string,
    replies: DeviceReply[],
): Promise<void> {
    for (const r of replies) {
        try {
            await unwrap(
                api.POST('/quick-replies', {
                    body: {
                        shortcut: r.shortcut,
                        title: r.shortcut,
                        body: r.text.trim().slice(0, 4096),
                    },
                }),
            );
        } catch (err) {
            if (err instanceof ApiError && err.status === 409) continue;
            throw err;
        }
    }
    await dismissDeviceOffer(ws);
    if (replies.length > 0) await AsyncStorage.removeItem(deviceKey(ws));
}

// ── Hooks ────────────────────────────────────────────────────────────────────

export type QuickReplyInput = {
    shortcut: string;
    title?: string;
    body: string;
};

/** The team's quick replies and the ways to change them. */
export function useQuickReplies() {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const key = qk.quickReplies(ws.id);
    const query = useQuery({
        queryKey: key,
        staleTime: 60_000,
        queryFn: () => fetchQuickReplies(api),
    });
    const refresh = () => queryClient.invalidateQueries({ queryKey: key });
    const save = useMutation({
        mutationFn: async (r: QuickReplyInput & { id?: string }) => {
            const body = {
                shortcut: normalizeShortcut(r.shortcut),
                title: r.title,
                body: r.body.trim(),
            };
            if (r.id)
                await unwrap(
                    api.PATCH('/quick-replies/{quickReplyId}', {
                        params: { path: { quickReplyId: r.id } },
                        body,
                    }),
                );
            else await unwrap(api.POST('/quick-replies', { body }));
        },
        onSuccess: refresh,
    });
    const remove = useMutation({
        mutationFn: (id: string) =>
            unwrapEmpty(
                api.DELETE('/quick-replies/{quickReplyId}', {
                    params: { path: { quickReplyId: id } },
                }),
            ),
        onSuccess: refresh,
    });
    return {
        workspaceId: ws.id,
        list: query.data ?? [],
        isLoading: query.isLoading,
        save: save.mutateAsync,
        remove: remove.mutateAsync,
        /** Uploads the device's replies (see offerDeviceReplies). */
        upload: async (replies: DeviceReply[]) => {
            await uploadDeviceReplies(api, ws.id, replies);
            await refresh();
        },
    };
}

/** The device replies to offer; empty when none, done, or not allowed. */
export function useDeviceReplyOffer(enabled: boolean) {
    const { ws } = useApi();
    const { list, isLoading } = useQuickReplies();
    return useQuery({
        queryKey: [...qk.quickReplies(ws.id), 'device-offer', list.length],
        enabled: enabled && !isLoading,
        staleTime: Infinity,
        gcTime: 0,
        meta: { persist: false },
        queryFn: () => offerDeviceReplies(ws.id, list),
    });
}
