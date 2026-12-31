import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { badRequest, bffJson } from '@/lib/server/bff';
import { bulkFilter } from '@/lib/server/inbox';
import type { Schemas } from '@/lib/types';

type Body = {
    ids?: unknown;
    query?: unknown;
    asOf?: unknown;
    dryRun?: unknown;
};

/**
 * Marks conversations read with one request: the chosen ones (`ids`), or
 * every one matching the list's filters (`query`) up to `asOf`. `dryRun`
 * only counts them.
 */
export async function POST(req: NextRequest) {
    const b = (await req.json().catch(() => ({}))) as Body;
    let body: Schemas['MarkConversationsReadRequest'];
    if (Array.isArray(b.ids)) {
        body = { conversation_ids: b.ids.map(String) };
    } else if (typeof b.query === 'string') {
        body = {
            filter: bulkFilter(b.query),
            dry_run: b.dryRun === true,
            ...(typeof b.asOf === 'string' && { as_of: b.asOf }),
        };
    } else return badRequest();
    return bffJson(
        req,
        async () =>
            (
                await api<Schemas['MarkConversationsReadResult']>(
                    '/conversations/read',
                    { method: 'POST', body, timeoutMs: 60_000 },
                )
            ).data,
    );
}
