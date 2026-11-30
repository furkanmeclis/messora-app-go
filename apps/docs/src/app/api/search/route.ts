import { requestHost } from '@/lib/host';
import { getReference } from '@/lib/source';

/** Full-text search over the reference of the host the visitor opened. */
export async function GET(req: Request) {
    try {
        const ref = await getReference(await requestHost());
        return ref.search.GET(req);
    } catch {
        return Response.json([], { status: 503 });
    }
}
