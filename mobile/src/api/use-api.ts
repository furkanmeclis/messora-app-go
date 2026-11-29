import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useI18n } from '@/i18n/i18n';
import { useActiveWorkspace, type Workspace } from '@/workspace/workspaces';

import {
    createApiClient,
    unwrap,
    type ApiClient,
    type Schemas,
} from './client';
import { qk } from './keys';

/** A typed API client for a workspace, with its session. */
export function clientFor(ws: Workspace, locale?: string): ApiClient {
    return createApiClient({
        origin: ws.origin,
        sessionId: ws.signedIn ? ws.id : undefined,
        locale,
    });
}

/** The active workspace's client and id (inside the signed-in shell). */
export function useApi(): { api: ApiClient; ws: Workspace } {
    const ws = useActiveWorkspace();
    const { intl } = useI18n();
    const api = useMemo(
        () => clientFor(ws, intl),
        // A new client only when the workspace or its session changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [ws.id, ws.origin, ws.signedIn, intl],
    );
    return { api, ws };
}

/** GET /me: the person, their role's permissions and the workspace. */
export function useMe() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.me(ws.id),
        staleTime: 5 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/me'))).data,
    });
}

export type Can = (permission: string) => boolean;

/** Permission checks for the signed-in member (nothing until /me loads). */
export function useCan(): Can {
    const me = useMe();
    const perms = me.data?.permissions;
    return useMemo(() => {
        const set = new Set(perms ?? []);
        return (p: string) => set.has(p);
    }, [perms]);
}

/** The active members (assignment, @mentions). */
export function useUsers() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.users(ws.id),
        staleTime: 5 * 60_000,
        queryFn: async () =>
            (await unwrap(api.GET('/users'))).data.filter(
                (u: Schemas['User']) => u.status === 'active',
            ),
    });
}

/** Contact tags (labels). */
export function useTags() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.tags(ws.id),
        staleTime: 5 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/tags'))).data,
    });
}
