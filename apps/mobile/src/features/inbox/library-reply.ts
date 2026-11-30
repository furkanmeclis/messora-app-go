import type { MediaAsset } from '@/features/library/api';

/** The reply body that sends a media library file (`media.asset_id`). */
export function libraryReply(
    asset: Pick<MediaAsset, 'id' | 'kind' | 'name'>,
    caption = '',
): Record<string, unknown> {
    const media: Record<string, unknown> = { asset_id: asset.id };
    if (asset.kind === 'document') media.filename = asset.name.slice(0, 240);
    if (caption && asset.kind !== 'audio')
        media.caption = caption.slice(0, 1024);
    return { type: asset.kind, media };
}
