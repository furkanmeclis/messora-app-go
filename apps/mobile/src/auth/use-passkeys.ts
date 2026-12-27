import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { unwrap, unwrapEmpty } from '@/api/client';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';

import { createPasskey, offersPasskeys, passkeyName } from './passkey';
import { fetchCapabilities } from './use-auth';

/** Whether this workspace's address offers passkeys in the app. */
export function usePasskeysOffered(enabled = true): boolean {
    const { ws } = useApi();
    const caps = useQuery({
        queryKey: ['public', ws.origin, 'mobile-capabilities'],
        enabled,
        meta: { persist: false },
        staleTime: 60_000,
        queryFn: () => fetchCapabilities(ws),
    });
    return offersPasskeys(caps.data);
}

export function usePasskeyList(enabled: boolean) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.passkeys(ws.id),
        enabled,
        meta: { persist: false },
        queryFn: async () => (await unwrap(api.GET('/me/passkeys'))).data,
    });
}

/**
 * Adds a passkey on this phone. Answers false when the person closed the
 * system's sheet. The server asks for a recent sign-in or confirmation
 * (REAUTH_REQUIRED).
 */
export function useAddPasskey() {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (): Promise<boolean> => {
            const { data } = await unwrap(api.POST('/me/passkeys/options'));
            const credential = await createPasskey(data.options);
            if (!credential) return false;
            await unwrap(
                api.POST('/me/passkeys', {
                    body: {
                        ceremony_token: data.ceremony_token,
                        credential,
                        name: passkeyName(),
                    },
                }),
            );
            return true;
        },
        onSuccess: (added) => {
            if (added)
                void queryClient.invalidateQueries({
                    queryKey: qk.passkeys(ws.id),
                });
        },
    });
}

export function useRenamePasskey() {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, name }: { id: string; name: string }) =>
            unwrap(
                api.PATCH('/me/passkeys/{passkeyId}', {
                    params: { path: { passkeyId: id } },
                    body: { name },
                }),
            ),
        onSuccess: () =>
            queryClient.invalidateQueries({ queryKey: qk.passkeys(ws.id) }),
    });
}

export function useRemovePasskey() {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) =>
            unwrapEmpty(
                api.DELETE('/me/passkeys/{passkeyId}', {
                    params: { path: { passkeyId: id } },
                }),
            ),
        onSuccess: () =>
            queryClient.invalidateQueries({ queryKey: qk.passkeys(ws.id) }),
    });
}
