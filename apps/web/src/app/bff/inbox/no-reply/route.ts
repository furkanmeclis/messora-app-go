import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { badRequest, bffJson } from '@/lib/server/bff';
import { bulkFilter } from '@/lib/server/inbox';
import type { Schemas } from '@/lib/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Body = {
    ids?: unknown;
    query?: unknown;
    asOf?: unknown;
    dryRun?: unknown;
    handedOver?: unknown;
    undo?: unknown;
};

/**
 * "No reply needed" for the chosen conversations (`ids`) or every waiting
 * one matching the list's filters (`query`), up to `asOf`. `dryRun` only
 * counts them; `undo` takes an earlier action back.
 */
export async function POST(req: NextRequest) {
    const b = (await req.json().catch(() => ({}))) as Body;
    if (b.undo !== undefined) {
        const batch = String(b.undo);
        if (!UUID.test(batch)) return badRequest();
        return bffJson(
            req,
            async () =>
                (
                    await api<Schemas['UndoNoReplyNeededResult']>(
                        `/conversations/no-reply-needed/${batch}/undo`,
                        { method: 'POST', timeoutMs: 60_000 },
                    )
                ).data,
        );
    }
    let chosen: Schemas['MarkNoReplyNeededRequest'];
    if (Array.isArray(b.ids)) chosen = { conversation_ids: b.ids.map(String) };
    else if (typeof b.query === 'string')
        chosen = { filter: bulkFilter(b.query) };
    else return badRequest();
    const body: Schemas['MarkNoReplyNeededRequest'] = {
        ...chosen,
        dry_run: b.dryRun === true,
        include_handed_over: b.handedOver === true,
        ...(typeof b.asOf === 'string' && { as_of: b.asOf }),
    };
    return bffJson(
        req,
        async () =>
            (
                await api<Schemas['MarkNoReplyNeededResult']>(
                    '/conversations/no-reply-needed',
                    { method: 'POST', body, timeoutMs: 60_000 },
                )
            ).data,
    );
}
