import type { NextRequest } from 'next/server';
import { PAGE } from '@/lib/inbox-live';
import { api } from '@/lib/server/api';
import { badRequest, bffJson } from '@/lib/server/bff';
import { inboxListQuery } from '@/lib/server/inbox';
import { UUID_RE } from '@/lib/server/stream';
import type { Conversation } from '@/lib/types';

/**
 * Rows of the inbox's list: `query` has the page's own filters, `ids` asks
 * only for these conversations (those that match and are visible come
 * back), `cursor` for the next page. A route handler, so live updates never
 * wait for a Server Action (they run one at a time).
 */
export async function GET(req: NextRequest) {
    const sp = req.nextUrl.searchParams;
    const q = inboxListQuery(sp.get('query') ?? '');
    const ids = sp.get('ids')?.split(',') ?? [];
    const cursor = sp.get('cursor');
    if (
        ids.length > PAGE ||
        ![...ids, ...(cursor ? [cursor] : [])].every((id) => UUID_RE.test(id))
    )
        return badRequest();
    if (ids.length > 0) q.set('ids', ids.join(','));
    if (cursor) q.set('cursor', cursor);
    return bffJson(req, async () => {
        const r = await api<Conversation[]>(`/conversations?${q}`, {
            signal: req.signal,
            patient: false,
        });
        return { items: r.data, more: !!r.nextCursor };
    });
}
