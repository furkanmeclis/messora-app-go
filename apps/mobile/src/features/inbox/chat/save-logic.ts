import type { Schemas } from '@/api/client';
import { shareFilename } from '@/features/library/detail-format';
import type { Workspace } from '@/workspace/workspaces';

import { conversationMediaUrl } from '../media';
import { snapshotView } from '../template-view';

/** Photos and videos go to the gallery, documents to the share sheet. */
export type Saveable = {
    kind: 'photo' | 'video' | 'document';
    uri: string;
    /** A safe local file name with its extension. */
    filename: string;
    mimeType?: string;
};

const two = (n: number) => String(n).padStart(2, '0');

/** "messora-20261203-014512": sorts by time, free of the sender's name. */
export function galleryName(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'messora';
    return (
        `messora-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}` +
        `-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`
    );
}

const GALLERY_EXT: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/heic': 'heic',
    'video/mp4': 'mp4',
    'video/3gpp': '3gp',
    'video/quicktime': 'mov',
};

/** Both galleries read the type from the extension, so there is always one. */
function galleryFile(iso: string, kind: 'photo' | 'video', mime?: string) {
    const type = mime?.split(';')[0]!.trim().toLowerCase() ?? '';
    const ext = GALLERY_EXT[type] ?? (kind === 'photo' ? 'jpg' : 'mp4');
    return `${galleryName(iso)}.${ext}`;
}

/**
 * The file a message carries that can be kept on the phone: a photo, a
 * video or a document, also in a template's header. Null for anything else
 * and while the file is not stored yet.
 */
export function saveableOf(
    m: Schemas['InboxMessage'],
    ws: Workspace,
    conversationId: string,
): Saveable | null {
    const at = m.occurred_at || m.created_at;
    if (m.template) {
        const v = snapshotView(ws, conversationId, m.template);
        const uri = v.missing ? undefined : v.mediaSrc;
        if (!uri) return null;
        switch (v.parsed.headerFormat) {
            case 'IMAGE':
                return {
                    kind: 'photo',
                    uri,
                    filename: galleryFile(at, 'photo'),
                };
            case 'VIDEO':
                return {
                    kind: 'video',
                    uri,
                    filename: galleryFile(at, 'video'),
                };
            case 'DOCUMENT':
                return {
                    kind: 'document',
                    uri,
                    filename: shareFilename(
                        v.mediaName ?? 'document',
                        'application/pdf',
                    ),
                    mimeType: 'application/pdf',
                };
            default:
                return null;
        }
    }
    const media = m.media;
    if (!media || media.status !== 'stored') return null;
    const uri = conversationMediaUrl(ws, conversationId, media.id);
    const mimeType = media.mime_type;
    switch (m.type) {
        case 'image':
            return {
                kind: 'photo',
                uri,
                filename: galleryFile(at, 'photo', mimeType),
                mimeType,
            };
        case 'video':
            return {
                kind: 'video',
                uri,
                filename: galleryFile(at, 'video', mimeType),
                mimeType,
            };
        case 'document':
            return {
                kind: 'document',
                uri,
                filename: shareFilename(
                    media.filename || 'document',
                    mimeType ?? '',
                ),
                mimeType,
            };
        default:
            return null;
    }
}
