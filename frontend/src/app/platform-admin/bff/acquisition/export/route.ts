import type { NextRequest } from 'next/server';
import { streamDownload } from '@/lib/server/stream';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Downloads the sign-ups by marketing source as CSV (admin host). */
export async function GET(req: NextRequest) {
    const q = new URLSearchParams();
    for (const k of ['from', 'to']) {
        const v = req.nextUrl.searchParams.get(k);
        if (v && DATE.test(v)) q.set(k, v);
    }
    const qs = q.toString();
    return streamDownload(
        req,
        `/platform/acquisition/export${qs ? `?${qs}` : ''}`,
        'platform',
    );
}
