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
