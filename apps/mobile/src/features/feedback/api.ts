import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { unwrap, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';

import type { State } from './logic';

const keys = {
    state: (ws: string) => wsKey(ws, 'feedback', 'state'),
    permissions: (ws: string) => wsKey(ws, 'feedback', 'permissions'),
};

/** Whether the person is asked, how often and about what. */
export function useFeedbackState() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: keys.state(ws.id),
        staleTime: 30 * 60_000,
        retry: false,
        meta: { persist: false },
        queryFn: async () => (await unwrap(api.GET('/feedback'))).data,
    });
}

function useStateMutation<A>(
    fn: (api: ReturnType<typeof useApi>['api'], args: A) => Promise<State>,
) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (args: A) => fn(api, args),
        onSuccess: (s) => {
            qc.setQueryData(keys.state(ws.id), s);
            void qc.invalidateQueries({ queryKey: keys.permissions(ws.id) });
        },
    });
}

export const useSetFrequency = () =>
    useStateMutation(
        async (api, body: Schemas['FeedbackFrequencyRequest']) =>
            (await unwrap(api.PUT('/feedback/frequency', { body }))).data,
    );

export const useLater = () =>
    useStateMutation(
        async (api, _: void) =>
            (await unwrap(api.POST('/feedback/invitation/later'))).data,
    );

/** Sends the answers; the questions were asked in the app's language. */
export function useSubmitAnswers() {
    const { locale } = useI18n();
    return useStateMutation(
        async (api, body: Schemas['FeedbackResponseRequest']) =>
            (
                await unwrap(
                    api.POST('/feedback/responses', {
                        params: { query: { locale } },
                        body,
                    }),
                )
            ).data,
    );
}

/** Takes the invitation that is due; null when another device has it. */
export function useClaimInvitation() {
    const { api, ws } = useApi();
    const { locale } = useI18n();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async () =>
            (
                await unwrap(
                    api.POST('/feedback/invitation', {
                        params: { query: { locale } },
                    }),
                )
            ).data.form,
        onSettled: () =>
            qc.setQueryData<State>(
                keys.state(ws.id),
                (s) => s && { ...s, invitation_due: false },
            ),
    });
}

export function useOpenForm() {
    const { api } = useApi();
    const { locale } = useI18n();
    return useMutation({
        mutationFn: async (q: {
            kind: 'module' | 'general' | 'listing';
            module?: string;
        }) =>
            (
                await unwrap(
                    api.GET('/feedback/form', {
                        params: { query: { ...q, locale } },
                    }),
                )
            ).data,
    });
}

export function useAllowListing() {
    const { api, ws } = useApi();
    const { locale } = useI18n();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (body: Schemas['FeedbackListingRequest']) =>
            (
                await unwrap(
                    api.POST('/feedback/listing', {
                        params: { query: { locale } },
                        body,
                    }),
                )
            ).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: wsKey(ws.id, 'feedback') }),
    });
}

/** The texts the person allowed Messora to publish. */
export function useFeedbackPermissions() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: keys.permissions(ws.id),
        meta: { persist: false },
        queryFn: async () =>
            (await unwrap(api.GET('/feedback/permissions'))).data,
    });
}

export function useWithdraw() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (permissionId: string) =>
            (
                await unwrap(
                    api.POST('/feedback/permissions/{permissionId}/withdraw', {
                        params: { path: { permissionId } },
                    }),
                )
            ).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: wsKey(ws.id, 'feedback') }),
    });
}
