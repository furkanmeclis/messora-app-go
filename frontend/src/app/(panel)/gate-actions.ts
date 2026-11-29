'use server';

import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

/** The plan catalogue (feature intro: which plans include a feature). */
export async function loadPlanCatalogAction(): Promise<
    ActionResult<Schemas['CatalogPlan'][]>
> {
    return runAction(
        async () => (await api<Schemas['CatalogPlan'][]>('/plan/catalog')).data,
    );
}
