'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';
import { splitEventTypes } from '@/lib/webhook-events';

const PAGE = '/settings/webhooks';
const path = (id: string) => `/webhook-endpoints/${encodeURIComponent(id)}`;

type Endpoint = Schemas['WebhookEndpoint'];
type EndpointSecret = Schemas['WebhookEndpointSecret'];
type Delivery = Schemas['WebhookDelivery'];

export type EndpointInput = {
    url: string;
    description: string;
    /** The workspace's events and, for a provider, the Partner API's. */
    event_types: Schemas['WebhookEventType'][];
    active: boolean;
    /** A provider workspace: the Partner API's events are set through it. */
    partner?: boolean;
};

type PartnerEvent = Schemas['PartnerWebhookEventType'];

/** The endpoint as the panel shows it: with its Partner API events. */
function withPartnerEvents(e: Endpoint, partner: readonly string[]): Endpoint {
    return {
        ...e,
        event_types: [
            ...e.event_types,
            ...(partner as Schemas['WebhookEventType'][]),
        ],
    };
}

async function createPartnerEndpoint(
    input: EndpointInput,
    idempotencyKey: string,
): Promise<EndpointSecret> {
    const { standard, partner } = splitEventTypes(input.event_types);
    const r = await api<Schemas['PartnerWebhookEndpointCreated']>(
        '/partner/webhook-endpoints',
        {
            method: 'POST',
            idempotencyKey,
            body: {
                url: input.url.trim(),
                description: input.description.trim(),
                active: input.active,
                event_types: partner as PartnerEvent[],
                standard_event_types: standard as Schemas['WebhookEventType'][],
            },
        },
    );
    return {
        endpoint: withPartnerEvents(r.data.endpoint, r.data.event_types),
        secret: r.data.secret,
    };
}

async function updatePartnerEndpoint(
    id: string,
    input: EndpointInput,
): Promise<Endpoint> {
    const { standard, partner } = splitEventTypes(input.event_types);
    const r = await api<Endpoint>(path(id), {
        method: 'PATCH',
        body: {
            url: input.url.trim(),
            description: input.description.trim(),
            active: input.active,
        },
    });
    const sub = await api<Schemas['PartnerWebhookSubscription']>(
        `/partner/webhook-endpoints/${encodeURIComponent(id)}/events`,
        {
            method: 'PUT',
            body: {
                event_types: partner as PartnerEvent[],
                standard_event_types: standard as Schemas['WebhookEventType'][],
            },
        },
    );
    return withPartnerEvents(
        { ...r.data, event_types: standard as Schemas['WebhookEventType'][] },
        sub.data.event_types,
    );
}

function endpointBody(input: EndpointInput) {
    return {
        url: input.url.trim(),
        description: input.description.trim(),
        event_types: input.event_types,
        active: input.active,
    };
}

export async function createWebhookAction(
    input: EndpointInput,
    idempotencyKey: string,
): Promise<ActionResult<EndpointSecret>> {
    const res = await runAction(async () => {
        if (input.partner) return createPartnerEndpoint(input, idempotencyKey);
        const r = await api<EndpointSecret>('/webhook-endpoints', {
            method: 'POST',
            idempotencyKey,
            body: endpointBody(input),
        });
        return r.data;
    });
    revalidatePath(PAGE);
    return res;
}

export async function updateWebhookAction(
    id: string,
    input: EndpointInput,
): Promise<ActionResult<Endpoint>> {
    const res = await runAction(
        async () =>
            input.partner
                ? updatePartnerEndpoint(id, input)
                : (
                      await api<Endpoint>(path(id), {
                          method: 'PATCH',
                          body: endpointBody(input),
                      })
                  ).data,
        (await getT())('webhooks.saved'),
    );
    revalidatePath(PAGE);
    return res;
}

export async function setWebhookActiveAction(
    id: string,
    active: boolean,
): Promise<ActionResult> {
    const res = await runAction(
        () =>
            api<Endpoint>(path(id), {
                method: 'PATCH',
                body: { active },
            }).then(() => undefined),
        (await getT())(active ? 'webhooks.enabled' : 'webhooks.disabledToast'),
    );
    revalidatePath(PAGE);
    return res;
}

export async function rotateWebhookSecretAction(
    id: string,
    graceHours: number,
): Promise<ActionResult<string>> {
    const res = await runAction(async () => {
        const r = await api<EndpointSecret>(`${path(id)}/rotate-secret`, {
            method: 'POST',
            body: { grace_hours: graceHours },
        });
        return r.data.secret;
    });
    revalidatePath(PAGE);
    return res;
}

export async function deleteWebhookAction(id: string): Promise<ActionResult> {
    const res = await runAction(
        () => api(path(id), { method: 'DELETE' }).then(() => undefined),
        (await getT())('webhooks.deleted'),
    );
    revalidatePath(PAGE);
    return res;
}

/** Queues a webhook.test delivery; quiet unless toast is set. */
export async function sendWebhookTestAction(
    id: string,
    toast = true,
): Promise<ActionResult<Delivery>> {
    return runAction(
        async () =>
            (await api<Delivery>(`${path(id)}/test`, { method: 'POST' })).data,
        toast ? (await getT())('webhooks.testQueued') : undefined,
    );
}

/** One endpoint by id, for a search result the list does not hold. */
export async function loadWebhookEndpoint(
    id: string,
): Promise<ActionResult<Endpoint>> {
    return runAction(async () => (await api<Endpoint>(path(id))).data);
}

export async function loadWebhookDeliveries(
    id: string,
    cursor: string | undefined,
    status: Schemas['WebhookDeliveryStatus'] | undefined,
): Promise<ActionResult<{ deliveries: Delivery[]; next?: string }>> {
    return runAction(async () => {
        const q = new URLSearchParams({ limit: '25' });
        if (cursor) q.set('cursor', cursor);
        if (status) q.set('status', status);
        const r = await api<Delivery[]>(`${path(id)}/deliveries?${q}`);
        return { deliveries: r.data, next: r.nextCursor };
    });
}

export async function redeliverWebhookAction(
    id: string,
): Promise<ActionResult<Delivery>> {
    const t = await getT();
    return runAction(async () => {
        const r = await api<Delivery>(
            `/webhook-deliveries/${encodeURIComponent(id)}/redeliver`,
            { method: 'POST' },
        );
        return r.data;
    }, t('webhooks.redeliveryQueued'));
}
