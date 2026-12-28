/**
 * URLs the panel puts into the `src` or `href` of media (previews of picked
 * files, library assets, template headers). Only addresses that can do
 * nothing but load content pass: blob: object URLs of picked files,
 * data:image/ URLs, http(s) URLs and paths on this site. A `javascript:` or
 * any other scheme gives undefined.
 *
 * The characters that could end an HTML attribute (`"`, `'`, `<`, `>`) are
 * percent-encoded. A valid URL never contains them unencoded, so a URL that
 * passes the scheme check comes back unchanged.
 */
export function safeMediaSrc(
    url: string | null | undefined,
): string | undefined {
    if (!url) return undefined;
    if (!/^(?:blob:|data:image\/|https?:\/\/|\/(?![/\\]))/i.test(url)) {
        return undefined;
    }
    return url.replace(
        /["'<>]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    );
}

/**
 * The small copy (640 px wide) of a media library picture: what bubbles,
 * template previews and forms show. The address names the file alone, so
 * the browser loads it once, wherever it is shown. A conversation is given
 * only for a file the viewer does not see in the library.
 */
export function libraryPreviewSrc(
    assetId: string,
    conversationId?: string,
): string {
    return (
        `/bff/library/${assetId}?preview=1` +
        (conversationId ? `&conversation=${conversationId}` : '')
    );
}

/** The small copy of a picture of a conversation (`/bff/media`). */
export function messagePreviewSrc(
    conversationId: string,
    mediaId: string,
): string {
    return `/bff/media/${conversationId}/${mediaId}?preview=1`;
}
