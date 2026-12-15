import {
    keepPreviousData,
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';

import { contactQuery } from './label';
import { historyOf, type Contact } from './helpers';

export const PAGE_SIZE = 50;

export type ContactFilter = { q?: string; tagId?: string };

/** The contact list, page by page (cursor pagination). */
export function useContactList(filter: ContactFilter) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: qk.contacts(ws.id, filter),
        initialPageParam: undefined as string | undefined,
        queryFn: async ({ pageParam }) =>
            unwrap(
                api.GET('/contacts', {
                    params: {
                        query: {
                            q: filter.q?.trim() || undefined,
                            tag_id: filter.tagId || undefined,
                            cursor: pageParam,
                            limit: PAGE_SIZE,
                        },
                    },
                }),
            ),
        getNextPageParam: (last) => last.meta.next_cursor || undefined,
        // While a new search loads, the previous results stay on screen.
        placeholderData: keepPreviousData,
    });
}

/**
 * How many contacts match the filter. The list is paged by cursor and such
 * pages have no total, so it is asked for on its own (a numbered page has
 * one).
 */
export function useContactCount(filter: ContactFilter) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.contactCount(ws.id, filter),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/contacts', {
                        params: {
                            query: {
                                q: filter.q?.trim() || undefined,
                                tag_id: filter.tagId || undefined,
                                page: 1,
                                limit: 1,
                            },
                        },
                    }),
                )
            ).meta.total ?? null,
    });
}

/** The workspace's contact groups. */
export function useContactGroups(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: wsKey(ws.id, 'contact-groups'),
        enabled,
        staleTime: 5 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/groups'))).data,
    });
}

export function useContact(id: string | undefined) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useQuery({
        queryKey: qk.contact(ws.id, id ?? '-'),
        enabled: Boolean(id),
        // A row of a loaded list shows at once, then refreshes.
        placeholderData: () => findInLists(queryClient, ws.id, id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/contacts/{contactId}', {
                        params: { path: { contactId: id! } },
                    }),
                )
            ).data,
    });
}

function findInLists(
    queryClient: ReturnType<typeof useQueryClient>,
    wsId: string,
    id: string | undefined,
): Contact | undefined {
    if (!id) return undefined;
    const lists = queryClient.getQueriesData<{
        pages: Schemas['ContactListResponse'][];
    }>({ queryKey: qk.contacts(wsId) });
    for (const [, data] of lists)
        for (const page of data?.pages ?? [])
            for (const c of page.data) if (c.id === id) return c;
    return undefined;
}

export function useContactNotes(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.contactNotes(ws.id, id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/contacts/{contactId}/notes', {
                        params: { path: { contactId: id } },
                    }),
                )
            ).data,
    });
}

/** The contact's conversations (a search by phone or @username, filtered to the contact). */
export function useContactHistory(
    contact: Contact | undefined,
    enabled = true,
) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.contactConversations(ws.id, contact?.id ?? '-'),
        enabled: Boolean(contact) && enabled,
        queryFn: async () => {
            const res = await unwrap(
                api.GET('/conversations', {
                    params: {
                        query: { q: contactQuery(contact!), limit: 50 },
                    },
                }),
            );
            return historyOf(contact!.id, res.data);
        },
    });
}

export function useAttributeKeys(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.attributeKeys(ws.id),
        enabled,
        staleTime: 10 * 60_000,
        queryFn: async () =>
            (await unwrap(api.GET('/contacts/attribute-keys'))).data,
    });
}

function useInvalidate() {
    const { ws } = useApi();
    const queryClient = useQueryClient();
    return (id?: string) => {
        void queryClient.invalidateQueries({ queryKey: qk.contacts(ws.id) });
        // New tags come with a contact, and the counts change.
        void queryClient.invalidateQueries({ queryKey: qk.tags(ws.id) });
        if (id)
            void queryClient.invalidateQueries({
                queryKey: qk.contact(ws.id, id),
            });
    };
}

export function useCreateContact() {
    const { api } = useApi();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: Schemas['CreateContactRequest']) =>
            (await unwrap(api.POST('/contacts', { body }))).data,
        onSuccess: () => invalidate(),
    });
}

export function useUpdateContact(id: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: Schemas['UpdateContactRequest']) =>
            (
                await unwrap(
                    api.PATCH('/contacts/{contactId}', {
                        params: { path: { contactId: id } },
                        body,
                    }),
                )
            ).data,
        onSuccess: (contact) => {
            queryClient.setQueryData(qk.contact(ws.id, id), contact);
            invalidate();
        },
    });
}

export function useDeleteContact(id: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: () =>
            unwrapEmpty(
                api.DELETE('/contacts/{contactId}', {
                    params: { path: { contactId: id } },
                }),
            ),
        onSuccess: () => {
            queryClient.removeQueries({ queryKey: qk.contact(ws.id, id) });
            invalidate();
        },
    });
}

/**
 * One action for many contacts (POST /contacts/bulk): add or remove a
 * tag (contacts.update) or delete (contacts.delete). The lists, the tags'
 * counts and the open contacts refresh afterwards.
 */
export function useBulkContacts() {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: Schemas['ContactBulkRequest']) =>
            (await unwrap(api.POST('/contacts/bulk', { body }))).data,
        onSuccess: () => {
            for (const queryKey of [
                qk.contacts(ws.id),
                qk.tags(ws.id),
                wsKey(ws.id, 'contact'),
                wsKey(ws.id, 'contact-groups'),
                wsKey(ws.id, 'tag-contacts'),
            ])
                void queryClient.invalidateQueries({ queryKey });
        },
    });
}

export function useAddNote(id: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: string) =>
            unwrap(
                api.POST('/contacts/{contactId}/notes', {
                    params: { path: { contactId: id } },
                    body: { body },
                }),
            ),
        onSuccess: () =>
            queryClient.invalidateQueries({
                queryKey: qk.contactNotes(ws.id, id),
            }),
    });
}

export function useDeleteNote(id: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (noteId: string) =>
            unwrapEmpty(
                api.DELETE('/contacts/{contactId}/notes/{noteId}', {
                    params: { path: { contactId: id, noteId } },
                }),
            ),
        onMutate: (noteId) => {
            queryClient.setQueryData<Schemas['Note'][]>(
                qk.contactNotes(ws.id, id),
                (notes) => notes?.filter((n) => n.id !== noteId),
            );
        },
        onSettled: () =>
            queryClient.invalidateQueries({
                queryKey: qk.contactNotes(ws.id, id),
            }),
    });
}
