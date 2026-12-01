/**
 * The emoji picker's recently used emojis and skin tone, kept per browser
 * (a convenience: an empty or blocked storage just shows no recent ones).
 */

export const RECENT_KEY = 'messora:emoji-recent';
export const SKIN_TONE_KEY = 'messora:emoji-skin-tone';
/** How many recent emojis the picker keeps: one row of its grid. */
export const RECENT_MAX = 9;

export const SKIN_TONES = [
    'none',
    'light',
    'medium-light',
    'medium',
    'medium-dark',
    'dark',
] as const;
export type SkinTone = (typeof SKIN_TONES)[number];

/** Storage-like, so tests can pass a Map-backed stand-in. */
type Store = Pick<Storage, 'getItem' | 'setItem'>;

function store(): Store | null {
    try {
        return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
        return null;
    }
}

/** list with emoji moved (or added) to the front, at most max long. */
export function pushRecent(
    list: readonly string[],
    emoji: string,
    max = RECENT_MAX,
): string[] {
    if (!emoji) return [...list].slice(0, max);
    return [emoji, ...list.filter((e) => e !== emoji)].slice(0, max);
}

/** The stored recent emojis; anything malformed reads as none. */
export function readRecent(s: Store | null = store()): string[] {
    try {
        const v: unknown = JSON.parse(s?.getItem(RECENT_KEY) ?? '[]');
        if (!Array.isArray(v)) return [];
        return v
            .filter(
                (e): e is string =>
                    typeof e === 'string' && e.length > 0 && e.length <= 32,
            )
            .slice(0, RECENT_MAX);
    } catch {
        return [];
    }
}

/** Records emoji as used and returns the new list. */
export function rememberEmoji(
    emoji: string,
    s: Store | null = store(),
): string[] {
    const next = pushRecent(readRecent(s), emoji);
    try {
        s?.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
        // Full or blocked storage: the list lives for this view only.
    }
    return next;
}

export function readSkinTone(s: Store | null = store()): SkinTone {
    try {
        const v = s?.getItem(SKIN_TONE_KEY);
        return (SKIN_TONES as readonly string[]).includes(v ?? '')
            ? (v as SkinTone)
            : 'none';
    } catch {
        return 'none';
    }
}

export function saveSkinTone(tone: SkinTone, s: Store | null = store()) {
    try {
        s?.setItem(SKIN_TONE_KEY, tone);
    } catch {
        // As above.
    }
}
