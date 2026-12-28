import { NextResponse, type NextRequest } from 'next/server';
import { streamDownload, UUID_RE } from '@/lib/server/stream';

/**
 * A stored media file of a conversation, or the small copy of its picture
 * (`?preview=1`, 640 px wide), streamed from the API with the session. The
 * API decides visibility, sets a safe Content-Type and Content-Disposition
 * and says what the browser may keep (documents: nothing).
 */
export async function GET(
    req: NextRequest,
    ctx: { params: Promise<{ conversationId: string; mediaId: string }> },
) {
    const { conversationId, mediaId } = await ctx.params;
    if (!UUID_RE.test(conversationId) || !UUID_RE.test(mediaId)) {
        return new NextResponse('Not found', { status: 404 });
    }
    const preview =
        req.nextUrl.searchParams.get('preview') === '1' ? '?preview=true' : '';
    return streamDownload(
        req,
        `/conversations/${conversationId}/media/${mediaId}${preview}`,
        'session',
        { shown: true },
    );
}
