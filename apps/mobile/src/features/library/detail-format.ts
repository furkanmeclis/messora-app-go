import { formatBytes } from '@/features/inbox/media';
import type { Translate } from '@/i18n/translate';

import type { MediaAsset } from './api';

/**
 * Pure helpers of the library's file screen (unit-tested): the preview's
 * size, durations, the facts in the details section and a file name for
 * sharing.
 */

/**
 * The preview's size: the file's own aspect ratio fitted in the box, or a
 * 4:3 box when the dimensions are unknown. Never taller than `maxHeight`.
 */
export function previewSize(
    asset: Pick<MediaAsset, 'width' | 'height'>,
    maxWidth: number,
    maxHeight: number,
): { width: number; height: number } {
    const w = Math.max(1, Math.floor(maxWidth));
    const ratio =
        asset.width && asset.height && asset.width > 0 && asset.height > 0
            ? asset.width / asset.height
            : 4 / 3;
    let width = w;
    let height = Math.round(w / ratio);
    if (height > maxHeight) {
        height = Math.floor(maxHeight);
        width = Math.round(height * ratio);
    }
    return { width, height };
}

/** 83_000 ms → "1:23"; an hour or more → "1:02:03". */
export function formatDurationMs(ms: number | null | undefined): string {
    if (!ms || ms <= 0) return '';
    const total = Math.round(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const ss = String(s).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** A date and time in the app language ("2 Dec 2026, 09:30"). */
export function formatDateTime(
    iso: string | null | undefined,
    intl: string,
): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat(intl, {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(d);
}

export type AssetFact = { key: string; label: string; value: string };

/**
 * The details section's rows, only those the API gives: type (and MIME
 * type), size, dimensions, duration, folder, tags, who uploaded it and
 * when, the last change and the last use.
 */
export function assetFacts(
    t: Translate,
    intl: string,
    a: MediaAsset,
): AssetFact[] {
    const rows: AssetFact[] = [
        {
            key: 'type',
            label: t('library.type'),
            value: `${t(`library.kindOne.${a.kind}`)} · ${a.mime_type}`,
        },
        {
            key: 'size',
            label: t('library.size'),
            value: formatBytes(a.size_bytes, intl),
        },
        {
            key: 'dimensions',
            label: t('library.dimensions'),
            value:
                a.width && a.height
                    ? t('library.pixels', { width: a.width, height: a.height })
                    : '',
        },
        {
            key: 'duration',
            label: t('library.duration'),
            value: formatDurationMs(a.duration_ms),
        },
        { key: 'folder', label: t('library.folder'), value: a.folder },
        { key: 'tags', label: t('library.tags'), value: a.tags.join(', ') },
        {
            key: 'owner',
            label: t('library.uploadedBy'),
            value: a.owner_name ?? '',
        },
        {
            key: 'created',
            label: t('library.uploadedAt'),
            value: formatDateTime(a.created_at, intl),
        },
        {
            key: 'updated',
            label: t('library.updatedAt'),
            value:
                a.updated_at !== a.created_at
                    ? formatDateTime(a.updated_at, intl)
                    : '',
        },
        {
            key: 'used',
            label: t('library.lastUsed'),
            value: formatDateTime(a.last_used_at, intl),
        },
    ];
    return rows.filter((r) => r.value !== '');
}

const EXT: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/quicktime': 'mov',
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'audio/ogg': 'ogg',
    'application/pdf': 'pdf',
};

/**
 * A safe local file name for sharing: unsafe characters become "_", and
 * the MIME type's extension is added when the name has none (so the share
 * sheet and Photos know the type).
 */
export function shareFilename(name: string, mime: string): string {
    const safe = name.replace(/[^\w.\- ]+/g, '_').trim() || 'file';
    if (/\.[A-Za-z0-9]{1,5}$/.test(safe)) return safe;
    const ext = EXT[mime.split(';')[0]!.trim().toLowerCase()];
    return ext ? `${safe}.${ext}` : safe;
}
