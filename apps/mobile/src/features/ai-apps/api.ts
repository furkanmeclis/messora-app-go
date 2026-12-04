import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';

export type AiAppsInfo = Schemas['MCPInfo'];
export type AiAppPack = AiAppsInfo['categories'][number];
export type AiConnection = Schemas['MCPConnection'];
export type AiAppsScope = 'mine' | 'workspace';

const keys = {
    info: (ws: string) => wsKey(ws, 'ai-apps', 'info'),
    connections: (ws: string, scope?: AiAppsScope) =>
        scope
            ? wsKey(ws, 'ai-apps', 'connections', scope)
            : wsKey(ws, 'ai-apps', 'connections'),
};

/** The address AI apps connect to and what they may be given. */
export function useAiAppsInfo() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: keys.info(ws.id),
        staleTime: 5 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/mcp/info'))).data,
    });
}

/** The member's connections, or everyone's (needs `api_keys.manage`). */
export function useAiConnections(scope: AiAppsScope) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: keys.connections(ws.id, scope),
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

/** Ends a connection: the app loses access at once. */
export function useDisconnect() {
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
            qc.invalidateQueries({ queryKey: keys.connections(ws.id) }),
    });
}
