/** Browser flag: single letters work as shortcuts (on unless switched off). */
export const SINGLE_KEYS_FLAG = 'messora:single-keys';

/** Keys closer together than this are text, not shortcuts. */
export const TYPING_MS = 300;

type Press = { key: string; at: number };

/**
 * Whether a key belongs to text somebody is typing: it follows another
 * character at once. The same key again (J, J, J through a list) does not.
 */
export function isTypedText(
    before: Press | null,
    key: string,
    at: number,
): boolean {
    return (
        before !== null &&
        before.key !== key &&
        at - before.at >= 0 &&
        at - before.at < TYPING_MS
    );
}
