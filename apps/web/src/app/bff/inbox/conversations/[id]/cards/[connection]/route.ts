import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { badRequest, bffJson } from '@/lib/server/bff';
import { UUID_RE } from '@/lib/server/stream';
import type { Schemas } from '@/lib/types';

/** Runs an action of the customer's card (a note, a task …). */
export async function POST(
    req: NextRequest,
    ctx: { params: Promise<{ id: string; connection: string }> },
) {
    const { id, connection } = await ctx.params;
    const body = (await req.json().catch(() => null)) as
        Schemas['ContactCardActionRequest'] | null;
    if (!UUID_RE.test(id) || !UUID_RE.test(connection) || !body)
        return badRequest();
    return bffJson(
        req,
        async () =>
            (
                await api<Schemas['ExtensionOperation']>(
                    `/conversations/${id}/contact-cards/${connection}/actions`,
                    {
                        method: 'POST',
                        body: { action: body.action, params: body.params },
                    },
                )
            ).data,
    );
}
