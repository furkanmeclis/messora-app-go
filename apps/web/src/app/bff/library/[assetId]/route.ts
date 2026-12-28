import { NextResponse, type NextRequest } from 'next/server';
import { streamDownload, UUID_RE } from '@/lib/server/stream';

/**
 * A library file, its small copy (`?preview=1`, 640 px wide) or its list
 * thumbnail (`?thumbnail=1`), or the file as an attachment
 * (`?download=1`), streamed from the API with the session (the
 * API checks that the viewer sees it). `?conversation=<id>` opens it as a
 * template header sent in that conversation (the inbox bubble).
 */
export async function GET(
    req: NextRequest,
    ctx: { params: Promise<{ assetId: string }> },
) {
    const { assetId } = await ctx.params;
    if (!UUID_RE.test(assetId)) {
        return new NextResponse('Not found', { status: 404 });
    }
    const p = req.nextUrl.searchParams;
    const q = new URLSearchParams();
    if (p.get('thumbnail') === '1') q.set('thumbnail', 'true');
    if (p.get('preview') === '1') q.set('preview', 'true');
    const download = p.get('download') === '1';
    if (download) q.set('download', 'true');
    const conversation = p.get('conversation');
    if (conversation && UUID_RE.test(conversation)) {
        q.set('conversation_id', conversation);
    }
    const qs = q.size ? `?${q}` : '';
    return streamDownload(
        req,
        `/library/assets/${assetId}/content${qs}`,
        'session',
        { shown: !download },
    );
}
