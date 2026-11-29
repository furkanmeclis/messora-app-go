import type { Schemas } from '@/api/client';

/**
 * An offer as a message inside the 24-hour window: its image from the
 * media library with the offer as caption, or the text alone. (With the
 * window closed the offer's linked template is sent instead.)
 */
export function offerText(o: Schemas['Offer']): string {
    return [
        `*${o.title}*`,
        o.discount_text,
        o.description,
        o.coupon_code ? `\`${o.coupon_code}\`` : '',
        o.cta_url ?? '',
    ]
        .map((s) => s?.trim())
        .filter(Boolean)
        .join('\n');
}

export function offerReply(o: Schemas['Offer']): {
    body: Record<string, unknown>;
    preview: string;
} {
    const text = offerText(o).slice(0, 1024);
    if (o.image_asset_id)
        return {
            body: {
                type: 'image',
                media: { asset_id: o.image_asset_id, caption: text },
            },
            preview: o.title,
        };
    return {
        body: { type: 'text', text: { body: offerText(o).slice(0, 4096) } },
        preview: o.title,
    };
}
