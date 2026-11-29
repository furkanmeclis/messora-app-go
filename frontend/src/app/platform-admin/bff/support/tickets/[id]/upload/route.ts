import { NextResponse, type NextRequest } from 'next/server';
import { streamUpload, UUID_RE } from '@/lib/server/stream';

/**
 * Uploads a file of the support team for a ticket's reply or note (admin
 * host). The admin host's proxy buffers request bodies up to 10 MB.
 */
const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(
    req: NextRequest,
    ctx: { params: Promise<{ id: string }> },
) {
    const { id } = await ctx.params;
    if (!UUID_RE.test(id)) {
        return new NextResponse('Not found', { status: 404 });
    }
    const name =
        (req.nextUrl.searchParams.get('filename') ?? '').trim().slice(0, 240) ||
        'file';
    return streamUpload(
        req,
        `/platform/support/tickets/${id}/attachments?${new URLSearchParams({ filename: name })}`,
        MAX_BYTES,
        'POST',
        'platform',
    );
}
