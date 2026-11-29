/** Query helpers of the admin lists (server and client). */

/** Reads page, limit and sort from the URL search params of a page. */
export function pageParams(
    sp: Record<string, string | undefined>,
    sorts: readonly string[],
    defaultLimit = 50,
) {
    const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
    const limit = [25, 50, 100, 200].includes(Number(sp.limit))
        ? Number(sp.limit)
        : defaultLimit;
    const sort = sorts.find((s) => s === sp.sort);
    return { page, limit, sort };
}

/** Copies the given URL parameters into an API query. */
export function apiQuery(
    sp: Record<string, string | undefined>,
    keys: readonly string[],
    extra: Record<string, string | number | undefined> = {},
) {
    const q = new URLSearchParams();
    for (const k of keys) {
        const v = sp[k]?.trim();
        if (v) q.set(k, v);
    }
    for (const [k, v] of Object.entries(extra))
        if (v !== undefined && v !== '') q.set(k, String(v));
    return q;
}
