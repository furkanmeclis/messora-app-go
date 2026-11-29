import { NextResponse, type NextRequest } from 'next/server';
import { streamEvents, UUID_RE } from '@/lib/server/stream';

export const dynamic = 'force-dynamic';

/**
 * Asks the AI assistant in a thread: the answer streams back as the Go
 * API's server-sent events (docs/ASSISTANT.md).
 */
export async function POST(
    req: NextRequest,
    ctx: { params: Promise<{ threadId: string }> },
) {
    const { threadId } = await ctx.params;
    if (!UUID_RE.test(threadId)) {
        return new NextResponse('Not found', { status: 404 });
    }
    return streamEvents(req, `/assistant/threads/${threadId}/messages`);
}
