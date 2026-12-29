'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import type { AutoReplies, AutoReplySettings } from '@/lib/auto-replies';
import { runAction } from '@/lib/server/actions';
import { api } from '@/lib/server/api';
import type { ActionResult, Schemas } from '@/lib/types';

const PAGE = '/settings/auto-replies';
const of = (number: string | null) =>
    number ? `?phone_number_id=${encodeURIComponent(number)}` : '';

/** Saves the settings of the workspace or of one number. A tag that does
 * not exist yet is made first. */
export async function saveAutoRepliesAction(
    number: string | null,
    input: AutoReplySettings,
    newTag?: string,
): Promise<ActionResult<AutoReplies>> {
    const t = await getT();
    const res = await runAction(async () => {
        const effects = { ...input.effects };
        if (newTag)
            effects.tag_id = (
                await api<Schemas['Tag']>('/tags', {
                    method: 'POST',
                    body: { name: newTag },
                })
            ).data.id;
        return (
            await api<AutoReplies>(`${PAGE}${of(number)}`, {
                method: 'PUT',
                body: { ...input, effects },
            })
        ).data;
    }, t('autoReplies.saved'));
    // Also after an error: the tag may have been made.
    revalidatePath(PAGE);
    return res;
}

/** The number uses the workspace's settings again. */
export async function resetAutoRepliesAction(
    number: string,
): Promise<ActionResult> {
    const t = await getT();
    const res = await runAction(
        () =>
            api(`${PAGE}${of(number)}`, { method: 'DELETE' }).then(
                () => undefined,
            ),
        t('autoReplies.scope.resetDone'),
    );
    if (res.ok) revalidatePath(PAGE);
    return res;
}

/** What settings that are not saved would have labelled. Changes nothing. */
export async function previewAutoRepliesAction(
    number: string | null,
    input: AutoReplySettings,
): Promise<ActionResult<Schemas['AutoReplyPreview']>> {
    return runAction(
        async () =>
            (
                await api<Schemas['AutoReplyPreview']>(
                    `${PAGE}/preview${of(number)}`,
                    { method: 'POST', body: input },
                )
            ).data,
    );
}

/** Takes automatic replies out of the last campaigns' replies. */
export async function recountAutoRepliesAction(): Promise<
    ActionResult<Schemas['AutoReplyRecount']>
> {
    return runAction(
        async () =>
            (
                await api<Schemas['AutoReplyRecount']>(`${PAGE}/recount`, {
                    method: 'POST',
                })
            ).data,
    );
}
