import { NextResponse, type NextRequest } from 'next/server';
import { streamDownload } from '@/lib/server/stream';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Downloads the İYS consent evidence of a period as CSV (the API checks
 * iys.read, the range and records the export in the audit log). */
export async function GET(req: NextRequest) {
    const sp = req.nextUrl.searchParams;
    const from = sp.get('from') ?? '';
    const to = sp.get('to') ?? '';
    if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
        return new NextResponse('Bad request', { status: 400 });
    }
    return streamDownload(
        req,
        `/iys/evidence?${new URLSearchParams({ from, to })}`,
    );
}
