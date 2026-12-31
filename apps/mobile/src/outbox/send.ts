import { File, UploadType } from 'expo-file-system';

import { unwrap, type ApiClient, type Schemas } from '@/api/client';
import { ApiError, toApiError } from '@/api/errors';
import { apiBaseUrl } from '@/api/host';
import { sessions } from '@/auth/session';
import type { Workspace } from '@/workspace/workspaces';

import { outbox, type OutboxItem, type OutboxMedia } from './outbox';

/**
 * Uploads a local file to WhatsApp's media store through the API
 * (POST /media, the raw bytes) and returns the media id to send. Uses the
 * native uploader, which streams the file instead of reading it into JS.
 */
export async function uploadMedia(
    ws: Workspace,
    media: OutboxMedia,
    phoneNumberId?: string,
): Promise<Schemas['UploadedMedia']> {
    const q = new URLSearchParams({ filename: media.filename.slice(0, 240) });
    if (phoneNumberId) q.set('phone_number_id', phoneNumberId);
    const url = `${apiBaseUrl(ws.origin)}/media?${q}`;
    const file = new File(media.uri);
    const send = async (token: string | null) =>
        file.upload(url, {
            httpMethod: 'POST',
            uploadType: UploadType.BINARY_CONTENT,
            mimeType: media.mimeType,
            headers: {
                Accept: 'application/json',
                'Content-Type': media.mimeType,
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
        });
    let token = await sessions.accessToken(ws.id);
    let res = await send(token);
    if (res.status === 401 && token) {
        token = await sessions.renewAfterExpiry(ws.id, token);
        res = await send(token);
    }
    let body: unknown;
    try {
        body = JSON.parse(res.body);
    } catch {
        body = undefined;
    }
    if (res.status < 200 || res.status >= 300)
        throw toApiError(res.status, body);
    const data = (body as { data?: Schemas['UploadedMedia'] } | undefined)
        ?.data;
    if (!data) throw new ApiError(res.status, 'upload_failed', 'Upload failed');
    return data;
}

type ReplyBody = Schemas['ReplyRequest'];

/** The reply for an item (media must have been uploaded first). */
export function replyBody(item: OutboxItem, mediaId?: string): ReplyBody {
    const p = item.payload;
    switch (p.type) {
        case 'text':
            return {
                type: 'text',
                text: { body: p.body },
                ...(p.replyTo ? { reply_to: p.replyTo } : {}),
            };
        case 'template':
            return {
                type: 'template',
                template: {
                    name: p.name,
                    language: p.language,
                    ...(p.params
                        ? { params: p.params as Schemas['CampaignParams'] }
                        : {}),
                },
            };
        case 'raw':
            return p.body as ReplyBody;
        case 'media':
            return {
                type: p.media.kind,
                media: {
                    id: mediaId,
                    ...(p.media.kind === 'document'
                        ? { filename: p.media.filename }
                        : {}),
                    ...(p.media.caption && p.media.kind !== 'audio'
                        ? { caption: p.media.caption }
                        : {}),
                },
                ...(p.replyTo ? { reply_to: p.replyTo } : {}),
            };
    }
}

/** Sends one outbox item; throws on failure (the runner records it). */
export async function sendItem(
    api: ApiClient,
    ws: Workspace,
    item: OutboxItem,
): Promise<Schemas['InboxMessage']> {
    let mediaId: string | undefined;
    if (item.payload.type === 'media') {
        if (item.uploadedId) mediaId = item.uploadedId;
        else {
            const up = await uploadMedia(
                ws,
                item.payload.media,
                item.phoneNumberId,
            );
            mediaId = up.id;
            // A failed reply after a good upload does not upload again.
            outbox.update((items) =>
                items.map((i) =>
                    i.id === item.id ? { ...i, uploadedId: up.id } : i,
                ),
            );
        }
    }
    const res = await unwrap(
        api.POST('/conversations/{conversationId}/messages', {
            params: {
                path: { conversationId: item.conversationId },
                header: { 'Idempotency-Key': item.id },
            },
            body: {
                ...replyBody(item, mediaId),
                ...(item.seen ? { if_last_message_id: item.seen } : {}),
            },
        }),
    );
    return res.data;
}
