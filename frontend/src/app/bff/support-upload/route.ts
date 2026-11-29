import type { NextRequest } from 'next/server';
import { streamUpload } from '@/lib/server/stream';

/** The API's hard limit (x-messora-raw-body of uploadSupportAttachment). */
const MAX_BYTES = 25 * 1024 * 1024;

/**
 * Uploads a screenshot or file for a support ticket, a reply or feedback.
 * The raw body streams to the API, which checks the platform's limits; the
 * proxy skips this route (see src/proxy.ts) and the session is checked here.
 */
export async function POST(req: NextRequest) {
    const name =
        (req.nextUrl.searchParams.get('filename') ?? '').trim().slice(0, 240) ||
        'file';
    return streamUpload(
        req,
        `/support/attachments?${new URLSearchParams({ filename: name })}`,
        MAX_BYTES,
    );
}
