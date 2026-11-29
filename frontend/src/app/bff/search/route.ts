import { NextResponse, type NextRequest } from 'next/server';
import { api, ApiError } from '@/lib/server/api';
import { getSessionToken } from '@/lib/server/session';
import { searchQuery, type SearchResults } from '@/lib/search-palette';

/**
 * The command palette's search: the browser asks the panel, the panel asks
 * the Go API with the user's session (which always scopes the search to the
 * workspace and the user's permissions). The browser never talks to the
 * search engine. Only known parameters are passed on.
 */
export async function GET(req: NextRequest) {
    if (!(await getSessionToken())) {
        return NextResponse.json(
            { error: { code: 'UNAUTHENTICATED', message: 'Sign in again.' } },
            { status: 401, headers: { 'Cache-Control': 'no-store' } },
        );
    }
    const sp = req.nextUrl.searchParams;
    const qs = searchQuery(
        sp.get('q') ?? '',
        (sp.get('types') ?? '').split(','),
        Number(sp.get('limit') ?? ''),
    );
    try {
        const r = await api<SearchResults>(`/search?${qs}`, {
            timeoutMs: 8_000,
        });
        return NextResponse.json(
            { data: r.data },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (e) {
        const err =
            e instanceof ApiError
                ? e
                : new ApiError(500, 'INTERNAL', 'Search failed.', '');
        const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
        if (err.retryAfter) headers['Retry-After'] = String(err.retryAfter);
        // 401, 403, 422 and 429 keep their status; anything else is a
        // failure the palette shows as "search is unavailable".
        const status = [401, 403, 422, 429].includes(err.status)
            ? err.status
            : 502;
        return NextResponse.json(
            {
                error: {
                    code: err.code,
                    message: err.message,
                    request_id: err.requestId,
                },
            },
            { status, headers },
        );
    }
}
