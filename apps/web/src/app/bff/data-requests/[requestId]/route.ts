import { NextResponse, type NextRequest } from 'next/server';
import { streamDownload, UUID_RE } from '@/lib/server/stream';

/** Downloads the encrypted ZIP of a company data export. */
export async function GET(
    req: NextRequest,
    ctx: { params: Promise<{ requestId: string }> },
) {
    const { requestId } = await ctx.params;
    if (!UUID_RE.test(requestId)) {
        return new NextResponse('Not found', { status: 404 });
    }
    return streamDownload(req, `/privacy/data-requests/${requestId}/download`);
}
