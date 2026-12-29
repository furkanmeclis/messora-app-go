/**
 * The start a draft's creator suggests (`suggested_start_at`): it starts
 * nothing. The start screen opens with it chosen while it is ahead, and
 * says so when it is over. null: a campaign without one, or no draft.
 */
export function suggestedStart(
    c:
        | { status: string; suggested_start_at?: string | null }
        | null
        | undefined,
    now = Date.now(),
): { at: string; passed: boolean } | null {
    if (c?.status !== 'draft' || !c.suggested_start_at) return null;
    const at = Date.parse(c.suggested_start_at);
    if (Number.isNaN(at)) return null;
    // Anything within a minute would start right away.
    return { at: c.suggested_start_at, passed: at <= now + 60_000 };
}
