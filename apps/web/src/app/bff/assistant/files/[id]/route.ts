import { NextResponse, type NextRequest } from 'next/server';
import { streamDownload, UUID_RE } from '@/lib/server/stream';

/** A file of the member's assistant: one they gave, or one it prepared. */
export async function GET(
    req: NextRequest,
    ctx: { params: Promise<{ id: string }> },
) {
    const { id } = await ctx.params;
    if (!UUID_RE.test(id)) {
        return new NextResponse('Not found', { status: 404 });
    }
    return streamDownload(req, `/assistant/files/${id}/content`);
}
