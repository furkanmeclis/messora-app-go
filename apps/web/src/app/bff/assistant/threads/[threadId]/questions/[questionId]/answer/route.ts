import { NextResponse, type NextRequest } from 'next/server';
import { streamEvents, UUID_RE } from '@/lib/server/stream';

export const dynamic = 'force-dynamic';

const QUESTION_ID = /^[A-Za-z0-9_.:#-]{1,200}$/;

/**
 * Answers a question of the assistant; the run then continues as
 * server-sent events.
 */
export async function POST(
    req: NextRequest,
    ctx: { params: Promise<{ threadId: string; questionId: string }> },
) {
    const { threadId, questionId } = await ctx.params;
    if (!UUID_RE.test(threadId) || !QUESTION_ID.test(questionId)) {
        return new NextResponse('Not found', { status: 404 });
    }
    return streamEvents(
        req,
        `/assistant/threads/${threadId}/questions/${encodeURIComponent(questionId)}/answer`,
    );
}
