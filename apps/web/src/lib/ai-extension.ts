/**
 * What the inbox shows when the AI agents extension is not active (docs/
 * EXTENSIONS.md §15). A failed AI turn reports the extension's state
 * (as /me tenant.plan.extensions names it) in the handoff's
 * reason_detail, the ai_error activity's detail and the conversation's
 * ai_status_detail. Pure: unit-tested.
 */

const STATES: ReadonlySet<string> = new Set([
    'not_installed',
    'not_entitled',
    'paused',
    'requires_inactive',
]);

/** The message key that explains an inactive AI extension's state, or
 * null when detail is not such a state (an AI error's own text). */
export function aiExtensionText(
    detail: string | null | undefined,
):
    | 'inbox.ai.extension.not_installed'
    | 'inbox.ai.extension.not_entitled'
    | 'inbox.ai.extension.paused'
    | 'inbox.ai.extension.requires_inactive'
    | null {
    if (!detail || !STATES.has(detail)) return null;
    return `inbox.ai.extension.${detail}` as ReturnType<typeof aiExtensionText>;
}

type Item = {
    kind: string;
    data?: { readonly [k: string]: unknown } | null;
};

function extensionError(a: Item): boolean {
    return a.kind === 'ai_error' && a.data?.reason === 'extension_inactive';
}

/**
 * The timeline with only the newest "AI extension not active" error. In
 * suggest mode the AI fails once per inbound message while the extension
 * is not active; one line says it. The order is kept.
 */
export function collapseExtensionErrors<T extends Item>(items: T[]): T[] {
    const last = items.findLastIndex(extensionError);
    if (last < 0) return items;
    return items.filter((a, i) => i === last || !extensionError(a));
}
