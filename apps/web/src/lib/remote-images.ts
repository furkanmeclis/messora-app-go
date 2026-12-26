/**
 * Pages that show WhatsApp template previews. A template's header image may
 * live on any https host (Meta accepts a public URL), so these pages allow
 * remote https images; the rest of the panel keeps img-src to its own origin
 * and Meta's CDN, so that user-written content (support tickets, notes) cannot load tracking
 * pixels.
 */
const PREVIEW_PAGES = ['/templates', '/campaigns', '/inbox'];

export function allowsRemoteImages(pathname: string): boolean {
    return PREVIEW_PAGES.some(
        (p) => pathname === p || pathname.startsWith(p + '/'),
    );
}

/**
 * Meta's image CDN hosts: template header examples and the thumbnails of
 * click-to-WhatsApp ads. Every panel page allows them: the browser keeps the
 * policy of the page it loaded first, so a template opened from another page
 * would otherwise show no image. Nobody else can serve files from them.
 */
export const META_IMAGE_HOSTS =
    'https://*.whatsapp.net https://*.fbcdn.net https://*.fbsbx.com https://*.cdninstagram.com';
