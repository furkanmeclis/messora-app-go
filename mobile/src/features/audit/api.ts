import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';

import { unwrap, type Schemas } from '@/api/client';
import { normalizeFilters } from '@/api/keys';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';

export type AuditLog = Schemas['AuditLog'];

/** The filters GET /audit-logs supports (no date range in the API). */
export type AuditFilter = {
    action?: string;
    actorId?: string;
    entityType?: string;
};

export const auditKeys = {
    list: (ws: string, f: AuditFilter) =>
        wsKey(ws, 'audit-logs', normalizeFilters(f)),
};

export const AUDIT_PAGE = 50;

export function useAuditLogs(filter: AuditFilter) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: auditKeys.list(ws.id, filter),
        initialPageParam: undefined as string | undefined,
        queryFn: async ({ pageParam }) =>
            unwrap(
                api.GET('/audit-logs', {
                    params: {
                        query: {
                            action: filter.action?.trim() || undefined,
                            actor_id: filter.actorId || undefined,
                            entity_type: filter.entityType || undefined,
                            cursor: pageParam,
                            limit: AUDIT_PAGE,
                        },
                    },
                }),
            ),
        getNextPageParam: (last) => last.meta.next_cursor || undefined,
        placeholderData: keepPreviousData,
    });
}

/** "user.login" → "user"; the area an action belongs to. */
export function areaOf(action: string): string {
    return action.split('.')[0] ?? action;
}

/** The actor as people read it, with the AI client or assistant it used. */
export function actorLabel(
    a: Schemas['AuditActor'],
    words: {
        system: string;
        unknown: string;
        apiKey: string;
        assistant: string;
    },
): string {
    const base =
        a.type === 'system'
            ? words.system
            : a.name || (a.type === 'api_key' ? words.apiKey : words.unknown);
    if (a.via === 'assistant') return `${base} · ${words.assistant}`;
    if (a.via === 'mcp') return `${base} · ${a.via_client || 'MCP'}`;
    return base;
}

/** One line per changed field ("name: Old → New"). */
export function changeLines(changes: Record<string, unknown>): string[] {
    const show = (v: unknown) =>
        v === null || v === undefined
            ? '—'
            : typeof v === 'object'
              ? JSON.stringify(v)
              : String(v);
    return Object.entries(changes).map(([k, v]) =>
        Array.isArray(v) && v.length === 2
            ? `${k}: ${show(v[0])} → ${show(v[1])}`
            : `${k}: ${show(v)}`,
    );
}

/** Distinct actors of the loaded entries (for the actor filter). */
export function actorsOf(logs: AuditLog[]): { id: string; name: string }[] {
    const seen = new Map<string, string>();
    for (const l of logs)
        if (l.actor.id && l.actor.type === 'user' && !seen.has(l.actor.id))
            seen.set(l.actor.id, l.actor.name || l.actor.id.slice(0, 8));
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
}
