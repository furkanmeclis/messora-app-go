'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, QuickReply } from '@/lib/types';

const PAGE = '/settings/quick-replies';
const path = (id: string) => `/quick-replies/${encodeURIComponent(id)}`;

export type QuickReplyForm = {
    shortcut: string;
    title: string;
    body: string;
    /** A media library file id; empty removes it. */
    media_asset_id: string;
};

/** The team's quick replies, for the inbox's "/" picker. */
export async function loadQuickRepliesAction(): Promise<QuickReply[]> {
    try {
        return (await api<QuickReply[]>('/quick-replies')).data;
    } catch {
        return [];
    }
}

export async function createQuickReplyAction(
    f: QuickReplyForm,
): Promise<ActionResult<QuickReply>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<QuickReply>('/quick-replies', {
                    method: 'POST',
                    body: {
                        shortcut: f.shortcut.trim(),
                        ...(f.title.trim() ? { title: f.title.trim() } : {}),
                        body: f.body,
                        ...(f.media_asset_id
                            ? { media_asset_id: f.media_asset_id }
                            : {}),
                    },
                })
            ).data,
        t('quickReplies.created'),
    );
    revalidatePath(PAGE);
    return res;
}

export async function updateQuickReplyAction(
    id: string,
    f: QuickReplyForm,
): Promise<ActionResult<QuickReply>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<QuickReply>(path(id), {
                    method: 'PATCH',
                    body: {
                        shortcut: f.shortcut.trim(),
                        title: f.title.trim(),
                        body: f.body,
                        media_asset_id: f.media_asset_id,
                    },
                })
            ).data,
        t('quickReplies.saved'),
    );
    revalidatePath(PAGE);
    return res;
}

export async function deleteQuickReplyAction(
    id: string,
): Promise<ActionResult> {
    const t = await getT();
    const res = await runAction(
        () => api(path(id), { method: 'DELETE' }).then(() => undefined),
        t('quickReplies.deleted'),
    );
    revalidatePath(PAGE);
    return res;
}
