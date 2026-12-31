import type { NextRequest } from 'next/server';
import { streamUpload } from '@/lib/server/stream';

/** The API's hard limit (x-messora-raw-body of uploadAssistantFile). */
const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Gives the assistant a file to read. The raw body streams to the API, which
 * tells the type from the content; the proxy skips this route (see
 * src/proxy.ts) and the session is checked here.
 */
export async function POST(req: NextRequest) {
    const name =
        (req.nextUrl.searchParams.get('filename') ?? '').trim().slice(0, 240) ||
        'file';
    return streamUpload(
        req,
        `/assistant/files?${new URLSearchParams({ filename: name })}`,
        MAX_BYTES,
    );
}
