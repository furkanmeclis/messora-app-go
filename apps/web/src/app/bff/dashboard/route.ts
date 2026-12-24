import { NextResponse, type NextRequest } from 'next/server';
import { api, ApiError } from '@/lib/server/api';
import type { Dashboard } from '@/lib/dashboard';

/*
 * The home dashboard's figures (GET /ops/dashboard), relayed on the user's
 * own session. A route handler rather than a Server Action, so that the
 * page's cards load side by side (Server Actions run one at a time).
 */

const noStore = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
    const q = new URLSearchParams();
    for (const k of ['from', 'to', 'tz', 'cards']) {
        const v = req.nextUrl.searchParams.get(k);
        if (v && v.length <= 64) q.set(k, v);
    }
    try {
        const r = await api<Dashboard>(`/ops/dashboard?${q}`, {
            timeoutMs: 20_000,
        });
        return NextResponse.json({ data: r.data }, { headers: noStore });
    } catch (err) {
        const e = err instanceof ApiError ? err : null;
        return NextResponse.json(
            { error: { code: e?.code ?? 'UNAVAILABLE' } },
            {
                status:
                    e && [401, 403, 422, 429].includes(e.status)
                        ? e.status
                        : 502,
                headers: noStore,
            },
        );
    }
}
