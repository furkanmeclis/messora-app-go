/**
 * Deep links into list pages: search results open a record with
 * ?id=<uuid> (templates, offers, webhooks, team). Free of React so it can
 * be unit tested with node:test.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DeepLink = {
    /** The record to open; null when the value is not a record id. */
    id: string | null;
    /** The address without the parameter (for history.replaceState). */
    url: string;
};

/**
 * Reads ?<name>= from href. Returns null without the parameter, otherwise
 * the id (lowercased; null if malformed) and href with it removed, so a
 * reload or the back button does not open the record again.
 */
export function takeDeepLink(href: string, name = 'id'): DeepLink | null {
    const url = new URL(href);
    if (!url.searchParams.has(name)) return null;
    const raw = url.searchParams.get(name)?.trim() ?? '';
    url.searchParams.delete(name);
    return {
        id: UUID.test(raw) ? raw.toLowerCase() : null,
        url: url.toString(),
    };
}

/** The page of a paged list (1-based) that holds the row at index. */
export function pageOf(index: number, pageSize: number): number {
    if (index < 0 || pageSize <= 0) return 1;
    return Math.floor(index / pageSize) + 1;
}
