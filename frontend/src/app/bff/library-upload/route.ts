import type { NextRequest } from 'next/server';
import { streamUpload } from '@/lib/server/stream';

/** Library files are at most 100 MB (the API checks the type). */
const MAX_BYTES = 100 * 1024 * 1024;

const PASS = [
    'filename',
    'visibility',
    'folder',
    'tags',
    'width',
    'height',
    'duration_ms',
];

/**
 * Uploads a file to the media library. The raw body streams to the API;
 * the proxy skips this route (src/proxy.ts) and the session is checked by
 * streamUpload.
 */
export async function POST(req: NextRequest) {
    const p = req.nextUrl.searchParams;
    const q = new URLSearchParams();
    for (const k of PASS) {
        const v = p.get(k);
        if (v) q.set(k, v.slice(0, 600));
    }
    if (!q.get('filename')) q.set('filename', 'file');
    return streamUpload(req, `/library/assets?${q}`, MAX_BYTES);
}
