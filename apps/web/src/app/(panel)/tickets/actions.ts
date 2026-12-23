'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { api } from '@/lib/server/api';
import type { CursorPage } from '@/lib/paging';
import { ticketQuery, type TicketFilters } from '@/lib/ticket-filters';
import type { ActionResult, Schemas } from '@/lib/types';

type Ticket = Schemas['Ticket'];

/** The next tickets of the list, with the list's own filters. */
export async function loadTicketsAction(
    filters: TicketFilters,
    cursor: string,
): Promise<ActionResult<CursorPage<Ticket>>> {
    return runAction(async () => {
        const q = ticketQuery(filters);
        q.set('cursor', cursor);
        const r = await api<Ticket[]>(`/tickets?${q}`);
        return { items: r.data, next: r.nextCursor };
    });
}

/** Opens a ticket (from a conversation or for a contact). */
export async function createTicketAction(
    body: Schemas['CreateTicketRequest'],
): Promise<ActionResult<Ticket>> {
    const t = await getT();
    const r = await runAction(async () => {
        const ticket = (await api<Ticket>('/tickets', { method: 'POST', body }))
            .data;
        return ticket;
    });
    revalidatePath('/tickets');
    revalidatePath('/inbox');
    if (r.ok) r.message = t('tickets.created', { number: r.data.number });
    return r;
}

/** Changes a ticket (only the fields given). */
export async function updateTicketAction(
    id: string,
    body: Schemas['UpdateTicketRequest'],
): Promise<ActionResult<Ticket>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (await api<Ticket>(`/tickets/${id}`, { method: 'PATCH', body }))
                .data,
        t('tickets.saved'),
    );
    revalidatePath(`/tickets/${id}`);
    revalidatePath('/tickets');
    return r;
}

/** Writes to the ticket's customer (text in the window, else a template). */
export async function sendTicketMessageAction(
    id: string,
    body: Schemas['TicketMessageRequest'],
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            api(`/tickets/${id}/messages`, { method: 'POST', body }).then(
                () => undefined,
            ),
        t('tickets.write.sent'),
    );
    revalidatePath(`/tickets/${id}`);
    return r;
}

/** Adds a note to the ticket. */
export async function addTicketNoteAction(
    id: string,
    body: string,
    audience: Schemas['NoteAudience'] = 'company',
): Promise<ActionResult> {
    const r = await runAction(() =>
        api(`/tickets/${id}/notes`, {
            method: 'POST',
            body: { body, audience },
        }).then(() => undefined),
    );
    revalidatePath(`/tickets/${id}`);
    return r;
}

/** The tickets of a conversation. */
export async function conversationTicketsAction(
    conversationId: string,
): Promise<ActionResult<Ticket[]>> {
    return runAction(
        async () =>
            (await api<Ticket[]>(`/conversations/${conversationId}/tickets`))
                .data,
    );
}

/** The SLA clocks and window of a conversation. */
export async function conversationSLAAction(
    conversationId: string,
): Promise<ActionResult<Schemas['SLAStatus']>> {
    return runAction(
        async () =>
            (
                await api<Schemas['SLAStatus']>(
                    `/conversations/${conversationId}/sla`,
                )
            ).data,
    );
}
