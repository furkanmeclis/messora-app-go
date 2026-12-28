/**
 * The API allows a member a number of requests per minute, shared by all
 * their tabs and devices. A refused read says when it may be tried again: whoever shows
 * something keeps it on the screen and waits.
 */

/** An error that says when to try again. */
type Refused = { status?: unknown; retryAfter?: unknown };

/** Longest wait before the next try, whatever the server says. */
const MAX_S = 60;

/**
 * Milliseconds to wait after a refused request; undefined for any other
 * error. Up to half as long again by chance, so that several tabs do not
 * come back at the same moment.
 */
export function retryDelay(err: unknown): number | undefined {
    const e = (err ?? {}) as Refused;
    if (e.status !== 429) return undefined;
    const s = Number(e.retryAfter);
    const wait = Number.isFinite(s) && s > 0 ? Math.min(s, MAX_S) : 2;
    return Math.round(wait * 1000 * (1 + Math.random() / 2));
}

const NAME = 'RATE_LIMITED';

/**
 * The digest of a render that failed because of the limit. It is all that
 * reaches the browser of an error on the server, so it carries the wait.
 */
export const rateLimitDigest = (retryAfter: number | undefined, id: string) =>
    `${NAME};${Math.ceil(retryAfter ?? 2)};${id}`;

/** The error behind such a digest, for retryDelay; undefined for others. */
export function fromDigest(
    digest: string | undefined,
): { status: 429; retryAfter: number } | undefined {
    const [name, seconds] = digest?.split(';') ?? [];
    return name === NAME
        ? { status: 429, retryAfter: Number(seconds) }
        : undefined;
}
