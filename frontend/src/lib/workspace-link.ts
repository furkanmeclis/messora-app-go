/**
 * Links into the shared app host (`app.<base>`) name their workspace with
 * `?workspace=<id>`, since that host serves every workspace without a
 * Kurumsal address of its own (docs/PHASE-17.md §5.14).
 */

/** The query parameter of links into the shared host. */
export const WORKSPACE_PARAM = 'workspace';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A workspace ID from a link, or undefined when it is not one. */
export function workspaceId(raw: unknown): string | undefined {
    const v = typeof raw === 'string' ? raw.trim() : '';
    return UUID.test(v) ? v.toLowerCase() : undefined;
}

/**
 * The workspace a relative `next` path names, e.g. `/billing?workspace=…`
 * after a sign-in from an e-mail link.
 */
export function workspaceOfPath(next: string): string | undefined {
    try {
        return workspaceId(
            new URL(next, 'http://x').searchParams.get(WORKSPACE_PARAM),
        );
    } catch {
        return undefined;
    }
}

/** path without its `workspace` parameter. */
export function withoutWorkspace(path: string): string {
    try {
        const u = new URL(path, 'http://x');
        u.searchParams.delete(WORKSPACE_PARAM);
        return u.pathname + u.search + u.hash;
    } catch {
        return '/';
    }
}
