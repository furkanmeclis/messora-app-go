import type { NextRequest } from 'next/server';
import { PARTS, type Part } from '@/lib/inbox-live';
import { badRequest, bffJson } from '@/lib/server/bff';
import { loadParts } from '@/lib/server/inbox';
import { UUID_RE } from '@/lib/server/stream';

/**
 * Parts of a conversation (`parts=conversation,messages`); null when the
 * member does not see it. `account` and `contact` are the ones the
 * conversation named: the API decides what may be read of them.
 */
export async function GET(
    req: NextRequest,
    ctx: { params: Promise<{ id: string }> },
) {
    const { id } = await ctx.params;
    const sp = req.nextUrl.searchParams;
    const parts = (sp.get('parts') ?? '').split(',') as Part[];
    const known = {
        account: sp.get('account') ?? undefined,
        contact: sp.get('contact') ?? undefined,
    };
    if (
        ![id, known.account, known.contact].every(
            (v) => v === undefined || UUID_RE.test(v),
        ) ||
        !parts.every((p) => PARTS.includes(p))
    )
        return badRequest();
    return bffJson(req, () =>
        loadParts(id, [...new Set(parts)], known, { signal: req.signal }),
    );
}
