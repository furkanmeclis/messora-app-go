import type { MediaAsset, MediaKind } from './api';

/**
 * WhatsApp's limits for a library file used in a send (docs/LIBRARY.md
 * "WhatsApp limits"), as the web panel checks them: a file picked or added
 * in the picker is checked here before it is used, and again by the API.
 */

const MB = 1024 * 1024;

const LIMITS: Record<MediaKind, { mimes: string[]; maxBytes: number }> = {
    image: { mimes: ['image/jpeg', 'image/png'], maxBytes: 5 * MB },
    video: { mimes: ['video/mp4', 'video/3gpp'], maxBytes: 16 * MB },
    audio: {
        mimes: [
            'audio/aac',
            'audio/amr',
            'audio/mpeg',
            'audio/mp4',
            'audio/ogg',
        ],
        maxBytes: 16 * MB,
    },
    document: {
        mimes: [
            'application/pdf',
            'text/plain',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        maxBytes: 100 * MB,
    },
};

/** Meta refuses images longer than this on an edge. */
const MAX_EDGE = 4096;

/** Images of these types beyond the limits are sent as a prepared copy. */
const CONVERTIBLE = ['image/jpeg', 'image/png', 'image/webp'];

/** The largest image (in pixels) the server prepares. */
const MAX_PIXELS = 40_000_000;

export type LimitProblem =
    | { code: 'kind'; want: MediaKind; have: MediaKind }
    | { code: 'gif' }
    | { code: 'type'; want: MediaKind }
    | { code: 'size'; want: MediaKind; maxMb: number; sizeMb: number }
    | { code: 'edge'; max: number };

type AssetLike = Pick<
    MediaAsset,
    'kind' | 'mime_type' | 'size_bytes' | 'width' | 'height'
>;

/**
 * Why a library file cannot be sent as `use` on WhatsApp; null when it can.
 * A JPEG, PNG or WebP measured at upload (at most 40 M pixels) goes as the
 * copy the server prepares (upright, on white, scaled to fit, never
 * cropped), whatever its size or edge.
 */
export function whatsappProblem(
    a: AssetLike,
    use: MediaKind,
): LimitProblem | null {
    if (a.kind !== use) return { code: 'kind', want: use, have: a.kind };
    const mime = a.mime_type.toLowerCase();
    if (use === 'image' && mime === 'image/gif') return { code: 'gif' };
    const l = LIMITS[use];
    const w = a.width ?? 0;
    const h = a.height ?? 0;
    if (use === 'image' && CONVERTIBLE.includes(mime) && w > 0 && h > 0) {
        if (w * h <= MAX_PIXELS) return null;
    }
    if (!l.mimes.includes(mime)) return { code: 'type', want: use };
    if (a.size_bytes > l.maxBytes) {
        return {
            code: 'size',
            want: use,
            maxMb: l.maxBytes / MB,
            sizeMb: Math.round((a.size_bytes / MB) * 10) / 10,
        };
    }
    if (use === 'image' && (w > MAX_EDGE || h > MAX_EDGE)) {
        return { code: 'edge', max: MAX_EDGE };
    }
    return null;
}

/** The share of an upload sent, as a whole percent below 100. */
export function uploadPercent(sent: number, total: number): number {
    if (!(total > 0) || !(sent > 0)) return 0;
    return Math.min(99, Math.floor((sent / total) * 100));
}
