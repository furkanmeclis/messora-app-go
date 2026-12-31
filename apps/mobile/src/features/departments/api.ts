import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { unwrap, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { useApi, useCan, useMe } from '@/api/use-api';
import { RESYNCED, useRealtimeEvents } from '@/realtime/realtime';

export type Department = Schemas['Department'];
export type MemberStatus = Schemas['MemberStatus'];

/** What the inbox needs of Departments mode (null outside it). */
export type DepartmentsMode = {
    /** Active departments, the default first. */
    departments: Department[];
    /** The ids of the departments I belong to. */
    mine: string[];
    me: { id: string; departments: string[]; readAll: boolean };
};

/**
 * Departments mode: the extension is active and its setup is finished.
 * While it is not (403 EXTENSION_NOT_ACTIVE or no setup), null: the
 * inbox works as before.
 */
export function useDepartmentsMode(): DepartmentsMode | null {
    const { api, ws } = useApi();
    const can = useCan();
    const me = useMe();
    const settings = useQuery({
        queryKey: qk.departmentSettings(ws.id),
        staleTime: 5 * 60_000,
        retry: false,
        queryFn: async () =>
            (await unwrap(api.GET('/departments/settings'))).data,
    });
    const on = settings.data?.mode === true;
    const list = useQuery({
        queryKey: qk.departments(ws.id),
        enabled: on,
        staleTime: 5 * 60_000,
        retry: false,
        queryFn: async () => (await unwrap(api.GET('/departments'))).data,
    });
    const myId = me.data?.user.id;
    const readAll = can('conversations.read_all');
    return useMemo(() => {
        if (!on || !list.data || !myId) return null;
        const departments = list.data.filter((d) => d.status === 'active');
        const mine = departments.filter((d) => d.my_role).map((d) => d.id);
        return {
            departments,
            mine,
            me: { id: myId, departments: mine, readAll },
        };
    }, [on, list.data, myId, readAll]);
}

/** My own status (available, busy, on a break). */
export function useMyStatus(enabled: boolean) {
    const { api, ws } = useApi();
    const client = useQueryClient();
    const me = useMe().data?.user.id;
    // Changed in the panel, or by coming back.
    useRealtimeEvents((_channel, e) => {
        if (
            e.type === RESYNCED ||
            (e.type === 'presence.updated' && e.user_id === me)
        )
            void client.invalidateQueries({ queryKey: qk.myStatus(ws.id) });
    });
    return useQuery({
        queryKey: qk.myStatus(ws.id),
        enabled,
        retry: false,
        queryFn: async () => (await unwrap(api.GET('/me/status'))).data,
    });
}

export function useSetMyStatus() {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: Schemas['MemberStatusInput']) =>
            (await unwrap(api.PUT('/me/status', { body }))).data,
        onSuccess: (data) => queryClient.setQueryData(qk.myStatus(ws.id), data),
    });
}

/** The moment a break of `minutes` ends. */
export function backAt(minutes: number, now = Date.now()): string {
    return new Date(now + minutes * 60_000).toISOString();
}

/** Who is in a department and how they are (the transfer's person list). */
export function useDepartmentPresence(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: [...qk.departments(ws.id), id, 'presence'],
        enabled: Boolean(id),
        retry: false,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/departments/{departmentId}/presence', {
                        params: { path: { departmentId: id! } },
                    }),
                )
            ).data,
    });
}

export type TransferInput = Schemas['TransferConversationInput'];

/**
 * Transfers a conversation. The answer is the API's real result: a
 * refusal is an error (never a 200); on success the conversation is
 * written to the caches, and lists are read again.
 */
export function useTransfer(conversationId: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: TransferInput) =>
            (
                await unwrap(
                    api.POST('/conversations/{conversationId}/transfer', {
                        params: { path: { conversationId } },
                        body,
                    }),
                )
            ).data,
        onSuccess: () =>
            void queryClient.invalidateQueries({
                queryKey: qk.conversations(ws.id),
            }),
    });
}
