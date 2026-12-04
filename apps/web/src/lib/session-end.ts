/**
 * Whether err is the API's answer to an ended session (an ApiError with
 * SESSION_INVALID): the person signs in again, nothing is broken.
 */
export function isSessionEnd(err: unknown): boolean {
    const e = err as { status?: unknown; code?: unknown } | null;
    return e?.status === 401 && e.code === 'SESSION_INVALID';
}
