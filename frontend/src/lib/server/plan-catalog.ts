import 'server-only';
import { api } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';

/** The plan catalogue for feature intros; empty when it cannot be read. */
export async function planCatalog(): Promise<Schemas['CatalogPlan'][]> {
    return api<Schemas['CatalogPlan'][]>('/plan/catalog')
        .then((r) => r.data)
        .catch(() => []);
}
