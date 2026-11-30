import type { NextRequest } from 'next/server';
import { streamDownload } from '@/lib/server/stream';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Downloads discount and bonus codes (all, or one batch's) as CSV (admin host). */
export async function GET(req: NextRequest) {
    const batch = req.nextUrl.searchParams.get('batch_id');
    const qs = batch && UUID.test(batch) ? `?batch_id=${batch}` : '';
    return streamDownload(
        req,
        `/platform/billing/codes/export${qs}`,
        'platform',
    );
}
