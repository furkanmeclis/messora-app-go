import type { NextRequest } from 'next/server';
import { streamDownload } from '@/lib/server/stream';

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Downloads the provider's usage report as CSV (GET /partner/usage with
 * format=csv): one row per customer of the filter and the totals. The API
 * checks the partner feature and partner.read; only known filters pass.
 */
export async function GET(req: NextRequest) {
    const sp = req.nextUrl.searchParams;
    const q = new URLSearchParams({ format: 'csv' });
    for (const key of ['from', 'to']) {
        const v = sp.get(key);
        if (v && YMD.test(v)) q.set(key, v);
    }
    const group = sp.get('group_by');
    if (group === 'day' || group === 'week' || group === 'month')
        q.set('group_by', group);
    const status = sp.get('status');
    if (status === 'active' || status === 'suspended') q.set('status', status);
    const text = (sp.get('q') ?? '').trim().slice(0, 100);
    if (text) q.set('q', text);
    return streamDownload(req, `/partner/usage?${q}`);
}
