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

/** A Server Action's result, as far as resolveRecord needs it. */
type LoadResult<T> = { ok: true; data: T } | { ok: false; code: string };

export type Resolved<T, E> =
    | { kind: 'found'; record: T }
    | { kind: 'missing' }
    | { kind: 'error'; result: E };

/**
 * Finds the record a deep link names: in the rows the page holds, else by
 * id from the API (a list can be capped or filtered). Only the API's
 * NOT_FOUND makes it missing; other failures are returned as they are.
 */
export async function resolveRecord<T, E extends LoadResult<T>>(
    id: string,
    find: (id: string) => T | undefined,
    load?: (id: string) => Promise<E>,
): Promise<Resolved<T, Exclude<E, { ok: true }>>> {
    const row = find(id);
    if (row !== undefined) return { kind: 'found', record: row };
    if (!load) return { kind: 'missing' };
    const r = await load(id);
    if (r.ok) return { kind: 'found', record: r.data };
    if (r.code === 'NOT_FOUND') return { kind: 'missing' };
    return { kind: 'error', result: r as Exclude<E, { ok: true }> };
}
