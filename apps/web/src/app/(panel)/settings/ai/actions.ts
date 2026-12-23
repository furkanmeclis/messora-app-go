'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

function refresh() {
    revalidatePath('/settings/ai', 'layout');
    revalidatePath('/ai-profiles', 'layout');
}

export async function saveAISettingsAction(
    body: Schemas['UpdateAISettingsRequest'],
): Promise<ActionResult<Schemas['AISettings']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['AISettings']>('/ai/settings', {
                    method: 'PUT',
                    body,
                })
            ).data,
        t('ai.settings.saved'),
    );
    refresh();
    return r;
}

/** Replaces the people besides the owner who may change the AI settings. */
export async function saveAIEditorsAction(
    userIds: string[],
): Promise<ActionResult<Schemas['AISettingsEditor'][]>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['AISettingsEditor'][]>(
                    '/ai/settings/editors',
                    { method: 'PUT', body: { user_ids: userIds } },
                )
            ).data,
        t('ai.settings.editors.saved'),
    );
    refresh();
    return r;
}
