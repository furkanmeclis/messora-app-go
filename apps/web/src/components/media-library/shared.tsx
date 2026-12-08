'use client';

import { inSentence } from '@/i18n/text';
import { FileAudio, FileText, Image as ImageIcon, Play } from 'lucide-react';
import type { Translate } from '@/i18n/translate';
import { librarySummaryAction } from '@/app/(panel)/library/actions';
import {
    uploadQuery,
    type AssetKind,
    type LimitProblem,
    type UploadChoice,
} from '@/lib/media-library';
import type { MediaAsset, MediaLibrarySummary } from '@/lib/types';
import { cn } from '@/lib/utils';
import { safeMediaSrc } from '@/lib/media-url';
import { sendFile, type SendOptions } from '@/lib/send-file';

export const KIND_ICON = {
    image: ImageIcon,
    video: Play,
    document: FileText,
    audio: FileAudio,
} satisfies Record<AssetKind, unknown>;

/** The preview of a library file: its thumbnail, else the kind's icon. */
export function AssetThumb({
    asset,
    className,
}: {
    asset: Pick<MediaAsset, 'id' | 'kind' | 'has_thumbnail' | 'name'>;
    className?: string;
}) {
    const Icon = KIND_ICON[asset.kind];
    return (
        <div
            className={cn(
                'flex items-center justify-center overflow-hidden bg-muted text-muted-foreground',
                className,
            )}
        >
            {asset.has_thumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element -- a streamed private file, not a static asset
                <img
                    src={`/bff/library/${asset.id}?thumbnail=1`}
                    alt={asset.name}
                    loading="lazy"
                    className="size-full object-cover"
                />
            ) : (
                <Icon className="size-8" />
            )}
        </div>
    );
}

/** The translated message of a WhatsApp limit problem. */
export function limitMessage(t: Translate, p: LimitProblem): string {
    switch (p.code) {
        case 'kind':
            return t('library.limits.kind', {
                have: inSentence(t(`library.kinds.${p.have}`)),
                want: inSentence(t(`library.kinds.${p.want}`)),
            });
        case 'type':
            return t(`library.limits.type.${p.want}`);
        case 'size':
            return t('library.limits.size', {
                size: p.sizeMb,
                max: p.maxMb,
                kind: inSentence(t(`library.kinds.${p.want}`)),
            });
        case 'edge':
            return t('library.limits.edge', { max: p.max });
        case 'gif':
            return t('library.limits.gif');
    }
}

let summary: Promise<MediaLibrarySummary | null> | null = null;

/**
 * The library summary (share default), read once per page load; null when
 * the user has no library access.
 */
export function librarySummary(): Promise<MediaLibrarySummary | null> {
    summary ??= librarySummaryAction()
        .then((r) => (r.ok ? r.data : null))
        .catch(() => null);
    return summary;
}

/** Forget the cached summary (after the settings change). */
export function resetLibrarySummary() {
    summary = null;
}

/** Width, height and duration of a video or audio file, as the browser
 * reads them (images are measured by the server). */
export function measureMedia(
    file: File,
): Promise<{ width?: number; height?: number; durationMs?: number }> {
    const video = file.type.startsWith('video/');
    if (!video && !file.type.startsWith('audio/')) return Promise.resolve({});
    return new Promise((resolve) => {
        const el = document.createElement(video ? 'video' : 'audio');
        const url = URL.createObjectURL(file);
        const done = (v: {
            width?: number;
            height?: number;
            durationMs?: number;
        }) => {
            URL.revokeObjectURL(url);
            resolve(v);
        };
        const timer = setTimeout(() => done({}), 3000);
        el.preload = 'metadata';
        el.onloadedmetadata = () => {
            clearTimeout(timer);
            const v = el as HTMLVideoElement;
            done({
                width: video ? v.videoWidth || undefined : undefined,
                height: video ? v.videoHeight || undefined : undefined,
                durationMs: Number.isFinite(el.duration)
                    ? el.duration * 1000
                    : undefined,
            });
        };
        el.onerror = () => {
            clearTimeout(timer);
            done({});
        };
        // An object URL always passes; the check keeps src to media URLs.
        const src = safeMediaSrc(url);
        if (src) {
            el.src = src;
        } else {
            clearTimeout(timer);
            done({});
        }
    });
}

export type UploadOutcome =
    | { ok: true; asset: MediaAsset; deduplicated: boolean }
    | { ok: false; message: string; aborted?: boolean };

/**
 * Uploads a file to the library with the user's choice, reporting progress
 * and stopping on `signal` (the library page and every picker use this,
 * so a file is checked, deduplicated and measured the same everywhere).
 */
export async function uploadToLibrary(
    file: File,
    choice: UploadChoice,
    extra: { folder?: string; tags?: string[] } = {},
    opts: SendOptions = {},
): Promise<UploadOutcome> {
    const dims = await measureMedia(file);
    const q = uploadQuery(file.name, choice, { ...extra, ...dims });
    const r = await sendFile<MediaAsset>(
        `/bff/library-upload?${q}`,
        file,
        opts,
    );
    if (!r.ok) {
        return {
            ok: false,
            aborted: r.aborted,
            message: r.message ?? (r.status ? `HTTP ${r.status}` : ''),
        };
    }
    return {
        ok: true,
        asset: r.data,
        deduplicated: r.data.deduplicated === true,
    };
}
