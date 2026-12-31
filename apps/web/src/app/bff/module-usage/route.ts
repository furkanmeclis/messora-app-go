import type { NextRequest } from 'next/server';
import { badRequest, bffJson } from '@/lib/server/bff';
import { api } from '@/lib/server/api';

/** How often modules were opened (components/feedback/usage.ts): numbers
 * only, sent in one go when the page is left or every few minutes. */
export async function POST(req: NextRequest) {
    const raw = await req.text();
    if (raw.length > 4096) return badRequest();
    let modules: Record<string, number>;
    try {
        modules = (JSON.parse(raw) as { modules: Record<string, number> })
            .modules;
    } catch {
        return badRequest();
    }
    return bffJson(req, async () => {
        await api('/feedback/usage', { method: 'POST', body: { modules } });
        return null;
    });
}
