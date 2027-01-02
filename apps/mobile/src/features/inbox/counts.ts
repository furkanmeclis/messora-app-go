import type { ApiClient } from '@/api/client';

import type { InboxChip } from './list-logic';

/*
 * GET /conversations/counts. Newer than this app's API description: an
 * older server answers 404, and any number can be missing.
 */
export type TabCounts = Partial<
    Record<Extract<InboxChip, 'all' | 'mine' | 'unassigned'>, number>
>;

export async function readTabCounts(api: ApiClient): Promise<TabCounts> {
    const get = api.GET as unknown as (
        path: string,
    ) => Promise<{ data?: unknown; response: Response }>;
    const r = await get('/conversations/counts');
    if (!r.response.ok) return {};
    const data = (r.data as { data?: Record<string, unknown> } | undefined)
        ?.data;
    const out: TabCounts = {};
    for (const key of ['all', 'mine', 'unassigned'] as const) {
        const n = data?.[key];
        if (typeof n === 'number' && n >= 0) out[key] = n;
    }
    return out;
}

/** The server stops counting at 100. */
export const shownCount = (n: number | undefined) =>
    n !== undefined && n > 99 ? '99+' : n;
