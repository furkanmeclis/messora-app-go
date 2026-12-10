import type { NextRequest } from 'next/server';
import { exportQuery } from '@/lib/google';
import { streamDownload } from '@/lib/server/stream';

/** Downloads the conversions for Google Ads as CSV (admin host). */
export async function GET(req: NextRequest) {
    const q = exportQuery(Object.fromEntries(req.nextUrl.searchParams));
    return streamDownload(
        req,
        `/platform/google/conversions/export${q}`,
        'platform',
    );
}
