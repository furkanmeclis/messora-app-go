import {
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';

import { unwrap, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';

export type Ticket = Schemas['Ticket'];
export type TicketStatus = Schemas['TicketStatus'];

type Page<T> = { data: T[]; next?: string };

/** Tickets the member may read (their departments; all with read_all). */
export function useTickets(f: { status?: TicketStatus }) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: qk.tickets(ws.id, f),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last: Page<Ticket>) => last.next,
        queryFn: async ({ pageParam }): Promise<Page<Ticket>> => {
            const res = await unwrap(
                api.GET('/tickets', {
                    params: {
                        query: {
                            ...(f.status ? { status: f.status } : {}),
                            limit: 30,
                            ...(pageParam ? { cursor: pageParam } : {}),
                        },
                    },
                }),
            );
            return { data: res.data, next: res.meta.next_cursor ?? undefined };
        },
    });
}

export function useTicket(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.ticket(ws.id, id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/tickets/{ticketId}', {
                        params: { path: { ticketId: id } },
                    }),
                )
            ).data,
    });
}

/** The ticket's SLA clocks and the customer service window. */
export function useTicketSLA(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: [...qk.ticket(ws.id, id), 'sla'],
        retry: false,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/tickets/{ticketId}/sla', {
                        params: { path: { ticketId: id } },
                    }),
                )
            ).data,
    });
}

export function useTicketNotes(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: [...qk.ticket(ws.id, id), 'notes'],
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/tickets/{ticketId}/notes', {
                        params: { path: { ticketId: id } },
                    }),
                )
            ).data,
    });
}

function useRefresh(id: string) {
    const { ws } = useApi();
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: qk.ticket(ws.id, id) });
        void queryClient.invalidateQueries({ queryKey: qk.tickets(ws.id) });
    };
}

export function useUpdateTicket(id: string) {
    const { api } = useApi();
    const refresh = useRefresh(id);
    return useMutation({
        mutationFn: async (body: Schemas['UpdateTicketRequest']) =>
            (
                await unwrap(
                    api.PATCH('/tickets/{ticketId}', {
                        params: { path: { ticketId: id } },
                        body,
                    }),
                )
            ).data,
        onSuccess: refresh,
    });
}

export function useAddTicketNote(id: string) {
    const { api } = useApi();
    const refresh = useRefresh(id);
    return useMutation({
        mutationFn: async (body: string) =>
            (
                await unwrap(
                    api.POST('/tickets/{ticketId}/notes', {
                        params: { path: { ticketId: id } },
                        body: { body },
                    }),
                )
            ).data,
        onSuccess: refresh,
    });
}

/** Writes to the customer as text (inside the service window). */
export function useWriteToCustomer(id: string) {
    const { api } = useApi();
    const refresh = useRefresh(id);
    return useMutation({
        mutationFn: async (text: string) =>
            (
                await unwrap(
                    api.POST('/tickets/{ticketId}/messages', {
                        params: { path: { ticketId: id } },
                        body: {
                            message: { type: 'text', text: { body: text } },
                        },
                    }),
                )
            ).data,
        onSuccess: refresh,
    });
}

/** My template requests that need (or got) the company's approval. */
export function useMyApprovals(enabled: boolean) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.myApprovals(ws.id),
        enabled,
        retry: false,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/approvals', {
                        params: { query: { mine: true } },
                    }),
                )
            ).data,
    });
}

/** A conversation's SLA clocks (Departments mode with departments-sla). */
export function useConversationSLA(conversationId: string, enabled: boolean) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: [...qk.conversation(ws.id, conversationId), 'sla'],
        enabled,
        retry: false,
        staleTime: 60_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/conversations/{conversationId}/sla', {
                        params: { path: { conversationId } },
                    }),
                )
            ).data,
    });
}
