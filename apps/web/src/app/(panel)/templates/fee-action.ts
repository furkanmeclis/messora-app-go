'use server';

import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

/** One template message to one person: contactId or a typed number. */
export type FeeQuery = {
    name: string;
    language: string;
    /** The sending number; the default one when omitted. */
    phoneNumberId?: string;
} & ({ contactId: string } | { to: string });

/** What Meta likely charges for it (GET /templates/fee). */
export async function templateFeeAction(
    f: FeeQuery,
): Promise<ActionResult<Schemas['TemplateFee']>> {
    const q = new URLSearchParams({
        template_name: f.name,
        template_language: f.language,
        ...(f.phoneNumberId ? { phone_number_id: f.phoneNumberId } : {}),
        ...('contactId' in f ? { contact_id: f.contactId } : { to: f.to }),
    });
    return runAction(
        async () =>
            (await api<Schemas['TemplateFee']>(`/templates/fee?${q}`)).data,
    );
}
