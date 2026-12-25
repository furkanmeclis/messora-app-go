/**
 * The lower-case name of the key of a keyboard event, "" without one: a
 * browser's autofill sends a `keydown` that has no `key`.
 */
export function pressedKey(e: { key?: string }): string {
    return e.key?.toLowerCase() ?? '';
}
