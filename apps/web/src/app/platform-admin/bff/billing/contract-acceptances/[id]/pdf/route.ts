import { NextResponse, type NextRequest } from 'next/server';
import { streamDownload, UUID_RE } from '@/lib/server/stream';

const DOCUMENTS = ['distance_sales', 'pre_information'];

/** Downloads a contract text as a company accepted it, as PDF (admin host). */
export async function GET(
    req: NextRequest,
    ctx: { params: Promise<{ id: string }> },
) {
    const { id } = await ctx.params;
    const document = req.nextUrl.searchParams.get('document') ?? '';
    if (!UUID_RE.test(id) || !DOCUMENTS.includes(document)) {
        return new NextResponse('Not found', { status: 404 });
    }
    return streamDownload(
        req,
        `/platform/billing/contract-acceptances/${id}/pdf?document=${document}`,
        'platform',
    );
}
