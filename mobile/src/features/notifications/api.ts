import {
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
    type InfiniteData,
} from '@tanstack/react-query';
import { useRef } from 'react';

import { unwrap, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';
import { RESYNCED, useRealtimeEvents } from '@/realtime/realtime';

import { toInput, type Preferences } from './model';

type Page = Schemas['NotificationList'];

const PAGE = 30;

/** The notification center's pages (newest first, `before` cursor). */
export function useNotificationList(unreadOnly: boolean) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: [...qk.notifications(ws.id), 'list', { unreadOnly }],
        initialPageParam: undefined as string | undefined,
        queryFn: async ({ pageParam }) =>
            (
                await unwrap(
                    api.GET('/notifications', {
                        params: {
                            query: {
                                limit: PAGE,
                                ...(pageParam ? { before: pageParam } : {}),
                                ...(unreadOnly ? { unread: true } : {}),
                            },
                        },
                    }),
                )
            ).data,
        getNextPageParam: (last: Page) =>
            last.has_more ? last.items[last.items.length - 1]?.id : undefined,
    });
}

/** Unread notifications of the active workspace (tab badge), kept live. */
export function useUnreadNotificationCount(): number {
    const { api, ws } = useApi();
    useNotificationsLive();
    const q = useQuery({
        queryKey: [...qk.notifications(ws.id), 'count'],
        staleTime: 30_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/notifications', {
                        params: { query: { limit: 1 } },
                    }),
                )
            ).data.unread_count,
    });
    return q.data ?? 0;
}

/**
 * Re-reads notifications when the realtime connection announces one (the
 * user's notifications channel is subscribed server-side). Bursts are
 * grouped into one refetch.
 */
export function useNotificationsLive() {
    const { ws } = useApi();
    const queryClient = useQueryClient();
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useRealtimeEvents((_channel, e) => {
        if (
            e.type !== 'notification.created' &&
            e.type !== 'notification.read' &&
            e.type !== RESYNCED
        )
            return;
        clearTimeout(timer.current);
        timer.current = setTimeout(
            () =>
                void queryClient.invalidateQueries({
                    queryKey: qk.notifications(ws.id),
                }),
            250,
        );
    });
}

function setRead(
    data: InfiniteData<Page> | undefined,
    match: (n: Schemas['Notification']) => boolean,
): InfiniteData<Page> | undefined {
    if (!data) return data;
    return {
        ...data,
        pages: data.pages.map((p) => ({
            ...p,
            items: p.items.map((n) =>
                match(n) && !n.read
                    ? { ...n, read: true, read_at: new Date().toISOString() }
                    : n,
            ),
        })),
    };
}

/** Marks one (or every) notification read, at once in the cache. */
export function useMarkRead() {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const key = qk.notifications(ws.id);
    const apply = (match: (n: Schemas['Notification']) => boolean) => {
        queryClient.setQueriesData<InfiniteData<Page>>(
            { queryKey: [...key, 'list'] },
            (d) => setRead(d, match),
        );
    };
    const one = useMutation({
        mutationFn: async (id: string) =>
            (
                await unwrap(
                    api.POST('/notifications/{notificationId}/read', {
                        params: { path: { notificationId: id } },
                    }),
                )
            ).data,
        onMutate: (id) => apply((n) => n.id === id),
        onSuccess: (d) =>
            queryClient.setQueryData([...key, 'count'], d.unread_count),
        onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
    });
    const all = useMutation({
        mutationFn: async () =>
            (await unwrap(api.POST('/notifications/read-all'))).data,
        onMutate: () => apply(() => true),
        onSuccess: () => queryClient.setQueryData([...key, 'count'], 0),
        onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
    });
    return { one, all };
}

export function useNotificationPreferences() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.notificationPrefs(ws.id),
        queryFn: async () =>
            (await unwrap(api.GET('/me/notification-preferences'))).data,
    });
}

/** Saves preferences optimistically; a failure restores the previous ones. */
export function useSavePreferences(callbacks: {
    onSaved?: () => void;
    onFailed?: (err: unknown) => void;
}) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const key = qk.notificationPrefs(ws.id);
    return useMutation({
        mutationFn: async (next: Preferences) =>
            (
                await unwrap(
                    api.PUT('/me/notification-preferences', {
                        body: toInput(next),
                    }),
                )
            ).data,
        onMutate: async (next) => {
            await queryClient.cancelQueries({ queryKey: key });
            const previous = queryClient.getQueryData<Preferences>(key);
            queryClient.setQueryData(key, next);
            return { previous };
        },
        onError: (err, _next, ctx) => {
            if (ctx?.previous) queryClient.setQueryData(key, ctx.previous);
            callbacks.onFailed?.(err);
        },
        onSuccess: (saved) => {
            queryClient.setQueryData(key, saved);
            callbacks.onSaved?.();
        },
    });
}
