import { NextResponse, type NextRequest } from 'next/server';
import { streamDownload, UUID_RE } from '@/lib/server/stream';

/** Opens an attachment of any company's ticket or feedback (admin host). */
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
        `/platform/support/attachments/${id}`,
        'platform',
    );
}
