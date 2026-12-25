import 'server-only';
import type { CursorPage } from '@/lib/paging';
import { api } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';

const PAGE = 100;

/** A page of the trash, last deleted first; next is the next page's number. */
export async function loadTrash(
    page: number,
): Promise<CursorPage<Schemas['TrashedContact']>> {
    const r = await api<Schemas['TrashedContact'][]>(
        `/contacts/trash?page=${page}&limit=${PAGE}`,
    );
    return {
        items: r.data,
        next: page * PAGE < (r.total ?? 0) ? String(page + 1) : undefined,
    };
}
