import type { NextRequest } from 'next/server';
import { getLocale } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { badRequest, bffJson } from '@/lib/server/bff';
import { UUID_RE } from '@/lib/server/stream';
import type { Schemas } from '@/lib/types';

/**
 * Has the connected systems asked for the customer's records again. A
 * route handler: it may take five seconds, and a Server Action would hold
 * up the reply being sent meanwhile (they run one at a time).
 */
export async function POST(
    req: NextRequest,
    ctx: { params: Promise<{ id: string }> },
) {
    const { id } = await ctx.params;
    if (!UUID_RE.test(id)) return badRequest();
    const b = (await req.json().catch(() => ({}))) as { force?: unknown };
    return bffJson(
        req,
        async () =>
            (
                await api<Schemas['ContactCard'][]>(
                    `/conversations/${id}/contact-cards/refresh?lang=${await getLocale()}`,
                    { method: 'POST', body: { force: b.force === true } },
                )
            ).data,
    );
}
