import type { Schemas } from '@/api/client';

export type LinkPreview = Schemas['LinkPreview'];

/** "www.shop.example.com" → "shop.example.com"; empty for a broken link. */
export function linkHost(url: string): string {
    const m = /^https?:\/\/([^/?#:]+)/i.exec(url);
    return (m?.[1] ?? '').replace(/^www\./i, '').toLowerCase();
}

/**
 * How the picture sits in the card: across the top with the page's own
 * proportions (within limits, so a tall picture does not fill the chat),
 * or as a small square beside the text when it is small or narrow. The
 * size is known before the picture loads, so the thread never jumps.
 */
export function linkPicture(
    image: LinkPreview['image'],
    width: number,
):
    | { kind: 'wide'; width: number; height: number }
    | { kind: 'side'; width: number; height: number }
    | null {
    if (!image) return null;
    const ratio =
        image.width > 0 && image.height > 0 ? image.width / image.height : 0;
    if (image.width >= 300 && ratio >= 1.2)
        return {
            kind: 'wide',
            width,
            height: Math.round(width / Math.min(2.2, Math.max(1.3, ratio))),
        };
    return { kind: 'side', width: 72, height: 72 };
}

/** The host on the card: the site's own name when the page gives one. */
export function linkSite(p: LinkPreview): string {
    return linkHost(p.url) || p.site_name || '';
}
