import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { badRequest, bffJson } from '@/lib/server/bff';
import { UUID_RE } from '@/lib/server/stream';

/** Marks the opened conversation read. */
export async function POST(
    req: NextRequest,
    ctx: { params: Promise<{ id: string }> },
) {
    const { id } = await ctx.params;
    if (!UUID_RE.test(id)) return badRequest();
    return bffJson(req, async () => {
        await api(`/conversations/${id}/read`, { method: 'POST' });
        return null;
    });
}
