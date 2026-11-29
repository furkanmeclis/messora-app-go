import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi, useCan } from '@/api/use-api';

export type Member = Schemas['User'];
export type Invitation = Schemas['Invitation'];
export type Role = Schemas['Role'];
export type RoleKey = Schemas['RoleKey'];

export const teamKeys = {
    all: (ws: string) => wsKey(ws, 'team'),
    members: (ws: string) => wsKey(ws, 'team', 'members'),
    invitations: (ws: string) => wsKey(ws, 'team', 'invitations'),
    roles: (ws: string) => wsKey(ws, 'team', 'roles'),
};

/**
 * Every member with any status (GET /users needs users.manage, so the
 * list is only asked for members who manage the team).
 */
export function useMembers() {
    const { api, ws } = useApi();
    const can = useCan();
    return useQuery({
        queryKey: teamKeys.members(ws.id),
        enabled: can('users.manage'),
        queryFn: async () =>
            sortMembers((await unwrap(api.GET('/users'))).data),
    });
}

export function useInvitations() {
    const { api, ws } = useApi();
    const can = useCan();
    return useQuery({
        queryKey: teamKeys.invitations(ws.id),
        enabled: can('users.manage'),
        queryFn: async () => (await unwrap(api.GET('/invitations'))).data,
    });
}

export function useRoles() {
    const { api, ws } = useApi();
    const can = useCan();
    return useQuery({
        queryKey: teamKeys.roles(ws.id),
        enabled: can('users.manage'),
        staleTime: 10 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/roles'))).data,
    });
}

export function useInvite() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (body: { email: string; role: RoleKey }) =>
            (await unwrap(api.POST('/invitations', { body }))).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: teamKeys.invitations(ws.id) }),
    });
}

export function useRevokeInvitation() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrapEmpty(
                api.DELETE('/invitations/{invitationId}', {
                    params: { path: { invitationId: id } },
                }),
            ),
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: teamKeys.invitations(ws.id) }),
    });
}

const RANK: Record<RoleKey, number> = {
    owner: 0,
    admin: 1,
    manager: 2,
    agent: 3,
};

/** Active members first, then by role (owner first) and name. */
export function sortMembers(list: Member[]): Member[] {
    return [...list].sort(
        (a, b) =>
            (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) ||
            RANK[a.role.key] - RANK[b.role.key] ||
            a.name.localeCompare(b.name),
    );
}

/**
 * The roles a member may invite as: never above their own (owners may
 * invite any role). The API checks again.
 */
export function invitableRoles(mine: RoleKey | undefined): RoleKey[] {
    const own = mine ? RANK[mine] : RANK.agent;
    return (Object.keys(RANK) as RoleKey[]).filter(
        (k) => RANK[k] >= own && (k !== 'owner' || mine === 'owner'),
    );
}

/** Permissions grouped by area ("campaigns" → its permissions). */
export function permissionsByArea(
    perms: Schemas['PermissionInfo'][],
    granted: readonly string[],
): {
    area: string;
    items: { key: string; description: string; on: boolean }[];
}[] {
    const map = new Map<
        string,
        { key: string; description: string; on: boolean }[]
    >();
    for (const p of perms) {
        const list = map.get(p.module) ?? [];
        list.push({
            key: p.key,
            description: p.description,
            on: granted.includes(p.key),
        });
        map.set(p.module, list);
    }
    return [...map.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([area, items]) => ({ area, items }));
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
