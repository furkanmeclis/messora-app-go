import { NextResponse, type NextRequest } from 'next/server';
import { streamDownload, UUID_RE } from '@/lib/server/stream';

/** Downloads the ZIP of one person's data. */
export async function GET(
    req: NextRequest,
    ctx: { params: Promise<{ exportId: string }> },
) {
    const { exportId } = await ctx.params;
    if (!UUID_RE.test(exportId)) {
        return new NextResponse('Not found', { status: 404 });
    }
    return streamDownload(req, `/privacy/contact-exports/${exportId}/download`);
}
