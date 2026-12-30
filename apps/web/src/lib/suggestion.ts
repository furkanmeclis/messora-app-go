// Suggestions of another product that a member can put away for a while.
// What was put away is kept in the browser, for each member on their own.

const DAY = 24 * 60 * 60 * 1000;
/** How long a suggestion that was put away stays away. */
export const QUIET_DAYS = 90;

const key = (name: string, user: string) =>
    `messora.suggestion.${name}.${user}`;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Whether the suggestion may be shown to the member now. */
export function maySuggest(
    store: Store,
    name: string,
    user: string,
    now: number,
): boolean {
    try {
        const at = Number(store.getItem(key(name, user)));
        return !(at > 0 && now - at < QUIET_DAYS * DAY);
    } catch {
        return false; // It could not be put away: better not shown at all.
    }
}

export function putAway(store: Store, name: string, user: string, now: number) {
    try {
        store.setItem(key(name, user), String(now));
    } catch {
        // Private mode or a full storage: it is back on the next visit.
    }
}
