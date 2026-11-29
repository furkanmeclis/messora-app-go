import { NextResponse, type NextRequest } from 'next/server';
import { streamDownload, UUID_RE } from '@/lib/server/stream';

/**
 * The sanitized original HTML of an inbound e-mail (admin host). The panel
 * reads it as text into a sandboxed frame (srcdoc, no scripts, no origin).
 */
export async function GET(
    req: NextRequest,
    ctx: { params: Promise<{ id: string }> },
) {
    const { id } = await ctx.params;
    if (!UUID_RE.test(id)) {
        return new NextResponse('Not found', { status: 404 });
    }
    return streamDownload(
        req,
        `/platform/support/messages/${id}/html`,
        'platform',
    );
}
