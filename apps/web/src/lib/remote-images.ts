/**
 * Pages that show WhatsApp template previews. A template's header image may
 * live on any https host (Meta accepts a public URL), so these pages allow
 * remote https images; the rest of the panel keeps img-src to its own origin
 * so that user-written content (support tickets, notes) cannot load tracking
 * pixels.
 */
const PREVIEW_PAGES = ['/templates', '/campaigns', '/inbox'];

export function allowsRemoteImages(pathname: string): boolean {
    return PREVIEW_PAGES.some(
        (p) => pathname === p || pathname.startsWith(p + '/'),
    );
}

/**
 * Meta's image CDN hosts: the thumbnail of the click-to-WhatsApp ad a
 * contact came from lives there. The contact page may load images from
 * these hosts only (not from any https host: it also shows user-written
 * notes).
 */
export const META_AD_IMAGE_HOSTS =
    'https://*.fbcdn.net https://*.fbsbx.com https://*.cdninstagram.com';

export function allowsAdImages(pathname: string): boolean {
    return /^\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i.test(
        pathname,
    );
}
