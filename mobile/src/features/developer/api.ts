import {
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { planHas, type GatedFeature } from '@/features/gates/gates';

export type ApiKey = Schemas['ApiKey'];
export type WebhookEndpoint = Schemas['WebhookEndpoint'];
export type WebhookDelivery = Schemas['WebhookDelivery'];
export type WebhookEventType = Schemas['WebhookEventType'];
export type DeliveryStatus = Schemas['WebhookDeliveryStatus'];
export type McpConnection = Schemas['MCPConnection'];

export const devKeys = {
    apiKeys: (ws: string) => wsKey(ws, 'developer', 'api-keys'),
    roles: (ws: string) => wsKey(ws, 'developer', 'roles'),
    endpoints: (ws: string) => wsKey(ws, 'developer', 'webhooks'),
    endpoint: (ws: string, id: string) =>
        wsKey(ws, 'developer', 'webhooks', id),
    deliveries: (ws: string, id: string, status?: DeliveryStatus) =>
        wsKey(ws, 'developer', 'webhooks', id, 'deliveries', status ?? 'all'),
    eventTypes: (ws: string) => wsKey(ws, 'developer', 'webhook-event-types'),
    mcpInfo: (ws: string) => wsKey(ws, 'developer', 'mcp-info'),
    mcpConnections: (ws: string, scope: McpScope) =>
        wsKey(ws, 'developer', 'mcp-connections', scope),
};

// ── Sections ────────────────────────────────────────────────────────────

export type SectionKey = 'apiKeys' | 'webhooks' | 'mcp';

export type DevSection = {
    key: SectionKey;
    feature: GatedFeature;
    /** The plan lacks the feature (existing items stay visible). */
    locked: boolean;
};

type MeLike = {
    permissions: readonly string[];
    tenant?: { plan?: { features: readonly string[] } | null } | null;
};

/**
 * The developer sections a member sees: API keys and webhooks need their
 * permission, connected apps are everyone's own. Each carries its plan lock.
 */
export function developerSections(me: MeLike | undefined): DevSection[] {
    if (!me) return [];
    const out: DevSection[] = [];
    const add = (key: SectionKey, feature: GatedFeature) =>
        out.push({ key, feature, locked: !planHas(me, feature) });
    if (me.permissions.includes('api_keys.manage'))
        add('apiKeys', 'public_api');
    if (me.permissions.includes('webhooks.manage')) add('webhooks', 'webhooks');
    add('mcp', 'mcp_server');
    return out;
}

// ── API keys ────────────────────────────────────────────────────────────

export type ScopeGroup = {
    module: string;
    scopes: { key: string; description: string }[];
};

/**
 * The scopes a key may get: the member's own permissions, grouped by their
 * module (the part before the dot), described from the role catalogue when
 * the member may read it.
 */
export function groupScopes(
    permissions: readonly string[],
    catalogue: readonly {
        key: string;
        module: string;
        description: string;
    }[] = [],
): ScopeGroup[] {
    const groups = new Map<string, ScopeGroup>();
    for (const key of [...permissions].sort()) {
        const info = catalogue.find((p) => p.key === key);
        const module = info?.module || key.split('.')[0] || key;
        const g = groups.get(module) ?? { module, scopes: [] };
        g.scopes.push({ key, description: info?.description ?? key });
        groups.set(module, g);
    }
    return [...groups.values()].sort((a, b) =>
        a.module.localeCompare(b.module),
    );
}

export type KeyDraft = { name: string; scopes: string[]; expiresDays: string };

/** The create body, or the problem with the draft. */
export function createKeyBody(
    d: KeyDraft,
):
    | { ok: true; body: Schemas['CreateApiKeyRequest'] }
    | { ok: false; error: 'name' | 'scopes' | 'expires' } {
    const name = d.name.trim();
    if (!name || name.length > 100) return { ok: false, error: 'name' };
    const scopes = [...new Set(d.scopes)];
    if (scopes.length === 0 || scopes.length > 40)
        return { ok: false, error: 'scopes' };
    const days = d.expiresDays.trim();
    if (days) {
        const n = Number(days);
        if (!Number.isInteger(n) || n < 1 || n > 3650)
            return { ok: false, error: 'expires' };
        return { ok: true, body: { name, scopes, expires_in_days: n } };
    }
    return { ok: true, body: { name, scopes } };
}

export function useApiKeys(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: devKeys.apiKeys(ws.id),
        enabled,
        queryFn: async () => (await unwrap(api.GET('/api-keys'))).data,
    });
}

/** The permission catalogue (only for members who manage users). */
export function usePermissionCatalogue(enabled: boolean) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: devKeys.roles(ws.id),
        enabled,
        staleTime: 10 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/roles'))).data.permissions,
    });
}

export function useCreateApiKey() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (body: Schemas['CreateApiKeyRequest']) =>
            (
                await unwrap(
                    api.POST('/api-keys', {
                        params: { header: { 'Idempotency-Key': randomUUID() } },
                        body,
                    }),
                )
            ).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: devKeys.apiKeys(ws.id) }),
    });
}

export function useRevokeApiKey() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrapEmpty(
                api.DELETE('/api-keys/{apiKeyId}', {
                    params: { path: { apiKeyId: id } },
                }),
            ),
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: devKeys.apiKeys(ws.id) }),
    });
}

// ── Webhooks ────────────────────────────────────────────────────────────

export const eventGroups = [
    'messages',
    'conversations',
    'campaigns',
    'contacts',
    'other',
] as const;
export type EventGroup = (typeof eventGroups)[number];

export function eventGroupOf(type: string): EventGroup {
    const prefix = type.split('.')[0];
    switch (prefix) {
        case 'message':
            return 'messages';
        case 'conversation':
            return 'conversations';
        case 'campaign':
            return 'campaigns';
        case 'contact':
            return 'contacts';
        default:
            return 'other';
    }
}

export type UrlProblem = 'empty' | 'invalid' | 'scheme' | 'credentials';

/** Checks the receiver URL as the panel does (HTTPS, no credentials). */
export function checkWebhookUrl(raw: string): UrlProblem | null {
    const url = raw.trim();
    if (!url) return 'empty';
    const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)/i.exec(url);
    if (!m || !m[2]) return 'invalid';
    const scheme = m[1]!.toLowerCase();
    if (scheme !== 'https' && scheme !== 'http') return 'scheme';
    if (m[2].includes('@')) return 'credentials';
    if (url.length < 9 || url.length > 2048) return 'invalid';
    return null;
}

export type EndpointDraft = {
    url: string;
    description: string;
    events: string[];
    active: boolean;
};

export function endpointBody(d: EndpointDraft) {
    return {
        url: d.url.trim(),
        description: d.description.trim(),
        event_types: [...new Set(d.events)].sort() as WebhookEventType[],
        active: d.active,
    };
}

/** Only what changed (PATCH needs at least one field). */
export function endpointPatch(
    before: WebhookEndpoint,
    d: EndpointDraft,
): Schemas['UpdateWebhookEndpointRequest'] | null {
    const next = endpointBody(d);
    const out: Schemas['UpdateWebhookEndpointRequest'] = {};
    if (next.url !== before.url) out.url = next.url;
    if (next.description !== before.description)
        out.description = next.description;
    if (next.active !== before.active) out.active = next.active;
    const prev = [...before.event_types].sort().join(',');
    if (next.event_types.join(',') !== prev) out.event_types = next.event_types;
    return Object.keys(out).length ? out : null;
}

export function useEndpoints(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: devKeys.endpoints(ws.id),
        enabled,
        queryFn: async () => (await unwrap(api.GET('/webhook-endpoints'))).data,
    });
}

export function useEndpoint(id: string | undefined) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useQuery({
        queryKey: devKeys.endpoint(ws.id, id ?? '-'),
        enabled: Boolean(id),
        placeholderData: () =>
            qc
                .getQueryData<WebhookEndpoint[]>(devKeys.endpoints(ws.id))
                ?.find((e) => e.id === id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/webhook-endpoints/{endpointId}', {
                        params: { path: { endpointId: id! } },
                    }),
                )
            ).data,
    });
}

export function useEventTypes(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: devKeys.eventTypes(ws.id),
        enabled,
        staleTime: 60 * 60_000,
        queryFn: async () =>
            (await unwrap(api.GET('/webhook-event-types'))).data,
    });
}

function useInvalidateWebhooks() {
    const { ws } = useApi();
    const qc = useQueryClient();
    return () => qc.invalidateQueries({ queryKey: devKeys.endpoints(ws.id) });
}

export function useCreateEndpoint() {
    const { api } = useApi();
    const done = useInvalidateWebhooks();
    return useMutation({
        mutationFn: async (d: EndpointDraft) =>
            (
                await unwrap(
                    api.POST('/webhook-endpoints', {
                        params: { header: { 'Idempotency-Key': randomUUID() } },
                        body: endpointBody(d),
                    }),
                )
            ).data,
        onSuccess: done,
    });
}

export function useUpdateEndpoint(id: string) {
    const { api } = useApi();
    const done = useInvalidateWebhooks();
    return useMutation({
        mutationFn: async (body: Schemas['UpdateWebhookEndpointRequest']) =>
            (
                await unwrap(
                    api.PATCH('/webhook-endpoints/{endpointId}', {
                        params: { path: { endpointId: id } },
                        body,
                    }),
                )
            ).data,
        onSuccess: done,
    });
}

export function useDeleteEndpoint() {
    const { api } = useApi();
    const done = useInvalidateWebhooks();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrapEmpty(
                api.DELETE('/webhook-endpoints/{endpointId}', {
                    params: { path: { endpointId: id } },
                }),
            ),
        onSuccess: done,
    });
}

export function useRotateSecret(id: string) {
    const { api } = useApi();
    const done = useInvalidateWebhooks();
    return useMutation({
        mutationFn: async (graceHours: number) =>
            (
                await unwrap(
                    api.POST('/webhook-endpoints/{endpointId}/rotate-secret', {
                        params: { path: { endpointId: id } },
                        body: { grace_hours: graceHours },
                    }),
                )
            ).data as Schemas['WebhookEndpointSecret'],
        onSuccess: done,
    });
}

export function useSendTest(id: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async () =>
            (
                await unwrap(
                    api.POST('/webhook-endpoints/{endpointId}/test', {
                        params: { path: { endpointId: id } },
                    }),
                )
            ).data,
        onSuccess: () =>
            qc.invalidateQueries({
                queryKey: wsKey(ws.id, 'developer', 'webhooks', id),
            }),
    });
}

export const DELIVERY_PAGE = 30;

export function useDeliveries(id: string, status?: DeliveryStatus) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: devKeys.deliveries(ws.id, id, status),
        initialPageParam: undefined as string | undefined,
        queryFn: async ({ pageParam }) =>
            unwrap(
                api.GET('/webhook-endpoints/{endpointId}/deliveries', {
                    params: {
                        path: { endpointId: id },
                        query: {
                            status,
                            cursor: pageParam,
                            limit: DELIVERY_PAGE,
                        },
                    },
                }),
            ),
        getNextPageParam: (last) => last.meta.next_cursor || undefined,
    });
}

export function useRedeliver(endpointId: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (deliveryId: string) =>
            (
                await unwrap(
                    api.POST('/webhook-deliveries/{deliveryId}/redeliver', {
                        params: { path: { deliveryId } },
                    }),
                )
            ).data,
        onSuccess: () =>
            qc.invalidateQueries({
                queryKey: wsKey(ws.id, 'developer', 'webhooks', endpointId),
            }),
    });
}

/** The tone of a delivery status (for badges). */
export function deliveryTone(
    s: DeliveryStatus,
): 'success' | 'danger' | 'warning' | 'neutral' {
    switch (s) {
        case 'succeeded':
            return 'success';
        case 'failed':
            return 'danger';
        case 'retrying':
            return 'warning';
        default:
            return 'neutral';
    }
}

// ── MCP ─────────────────────────────────────────────────────────────────

export type McpScope = 'mine' | 'workspace';

export function useMcpInfo() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: devKeys.mcpInfo(ws.id),
        staleTime: 5 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/mcp/info'))).data,
    });
}

export function useMcpConnections(scope: McpScope) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: devKeys.mcpConnections(ws.id, scope),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/mcp/connections', {
                        params: { query: { scope } },
                    }),
                )
            ).data,
    });
}

export function useRevokeMcp() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrapEmpty(
                api.DELETE('/mcp/connections/{connectionId}', {
                    params: { path: { connectionId: id } },
                }),
            ),
        onSuccess: () =>
            qc.invalidateQueries({
                queryKey: wsKey(ws.id, 'developer', 'mcp-connections'),
            }),
    });
}
