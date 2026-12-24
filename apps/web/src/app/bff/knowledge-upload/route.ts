import type { NextRequest } from 'next/server';
import { streamUpload, UUID_RE } from '@/lib/server/stream';

const MB = 1024 * 1024;

/**
 * Uploads to the AI knowledge base: a file as a new source, or with
 * `list` a CSV of questions into that list. The raw body streams to the
 * API; the proxy skips this route (src/proxy.ts) and the session is checked
 * by streamUpload.
 */
export async function POST(req: NextRequest) {
    const p = req.nextUrl.searchParams;
    const list = p.get('list');
    if (list) {
        return streamUpload(
            req,
            `/knowledge/sources/${UUID_RE.test(list) ? list : 'x'}/entries/import`,
            2 * MB,
        );
    }
    const q = new URLSearchParams({
        filename: (p.get('filename') || 'file').slice(0, 240),
    });
    const name = p.get('name');
    if (name) q.set('name', name.slice(0, 200));
    return streamUpload(req, `/knowledge/sources/file?${q}`, 20 * MB);
}
