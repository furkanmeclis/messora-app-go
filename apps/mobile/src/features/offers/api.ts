import {
    useMutation,
    useQuery,
    useQueryClient,
    type QueryClient,
} from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';

import { createBody, updateBody, type Offer, type OfferForm } from './form';

/**
 * Offer keys live under qk.offers (the inbox's list of active offers), so
 * a change here refreshes the inbox's offer sheet too.
 */
export const offerKeys = {
    all: (ws: string) => qk.offers(ws),
    list: (ws: string) => [...qk.offers(ws), 'list'] as const,
    one: (ws: string, id: string) => [...qk.offers(ws), 'one', id] as const,
    templates: (ws: string) => wsKey(ws, 'offer-templates'),
};

export function useOfferList() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: offerKeys.list(ws.id),
        queryFn: async () => (await unwrap(api.GET('/offers'))).data,
    });
}

function fromList(qc: QueryClient, ws: string, id: string | undefined) {
    if (!id) return undefined;
    return qc
        .getQueryData<Offer[]>(offerKeys.list(ws))
        ?.find((o) => o.id === id);
}

export function useOffer(id: string | undefined) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useQuery({
        queryKey: offerKeys.one(ws.id, id ?? '-'),
        enabled: Boolean(id),
        placeholderData: () => fromList(qc, ws.id, id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/offers/{offerId}', {
                        params: { path: { offerId: id! } },
                    }),
                )
            ).data,
    });
}

/** Marketing templates an offer can be linked to (as the panel lists). */
export function useOfferTemplates(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: offerKeys.templates(ws.id),
        enabled,
        staleTime: 5 * 60_000,
        queryFn: async () =>
            (await unwrap(api.GET('/templates'))).data.filter(
                (x: Schemas['Template']) =>
                    x.category.toUpperCase() === 'MARKETING',
            ),
    });
}

/** Creates (id undefined) or edits an offer. */
export function useSaveOffer(id?: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (f: OfferForm) =>
            id
                ? (
                      await unwrap(
                          api.PATCH('/offers/{offerId}', {
                              params: { path: { offerId: id } },
                              body: updateBody(f),
                          }),
                      )
                  ).data
                : (
                      await unwrap(
                          api.POST('/offers', {
                              params: {
                                  header: {
                                      'Idempotency-Key': Crypto.randomUUID(),
                                  },
                              },
                              body: createBody(f),
                          }),
                      )
                  ).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: offerKeys.all(ws.id) }),
    });
}

/** Ends an offer now: campaigns using it pause. */
export function useEndOffer() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) =>
            (
                await unwrap(
                    api.PATCH('/offers/{offerId}', {
                        params: { path: { offerId: id } },
                        body: { status: 'expired' },
                    }),
                )
            ).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: offerKeys.all(ws.id) }),
    });
}

export function useDeleteOffer() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrapEmpty(
                api.DELETE('/offers/{offerId}', {
                    params: { path: { offerId: id } },
                }),
            ),
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: offerKeys.all(ws.id) }),
    });
}

/**
 * The guided "New offer" screen: the offer and (with body.template) its
 * limited-time offer template in one request.
 */
export function useCreateGuidedOffer() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (body: Schemas['OfferInput']) =>
            (
                await unwrap(
                    api.POST('/offers', {
                        params: {
                            header: { 'Idempotency-Key': Crypto.randomUUID() },
                        },
                        body,
                    }),
                )
            ).data,
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: offerKeys.all(ws.id) });
            void qc.invalidateQueries({ queryKey: offerKeys.templates(ws.id) });
        },
    });
}
