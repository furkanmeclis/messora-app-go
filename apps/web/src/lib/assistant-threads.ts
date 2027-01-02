/**
 * The member's chats as the panel lists them, free of React so it can be unit
 * tested: by day, with a short time.
 */
import { formatTime, type DisplayPrefs } from './format.ts';

type Dated = { updated_at: string; last_message_at: string | null };

export const THREAD_GROUPS = ['today', 'yesterday', 'earlier'] as const;
export type ThreadGroup = (typeof THREAD_GROUPS)[number];

/** When something was last written; renaming a chat does not count. */
export const threadAt = (t: Dated) => t.last_message_at ?? t.updated_at;

const dayOf = (at: Date, prefs: DisplayPrefs) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: prefs.timeZone }).format(at);

function groupOf(iso: string, prefs: DisplayPrefs, now: Date): ThreadGroup {
    const day = dayOf(new Date(iso), prefs);
    const today = dayOf(now, prefs);
    if (day >= today) return 'today';
    // The day before by its name: a day is not always 24 hours long.
    const before = new Date(`${today}T12:00:00Z`);
    before.setUTCDate(before.getUTCDate() - 1);
    return day === before.toISOString().slice(0, 10) ? 'yesterday' : 'earlier';
}

/** The chats by day, newest first; only days that have some. */
export function groupThreads<T extends Dated>(
    threads: readonly T[],
    prefs: DisplayPrefs,
    now = new Date(),
): { key: ThreadGroup; threads: T[] }[] {
    const sorted = [...threads].sort(
        (a, b) => Date.parse(threadAt(b)) - Date.parse(threadAt(a)),
    );
    return THREAD_GROUPS.map((key) => ({
        key,
        threads: sorted.filter((t) => groupOf(threadAt(t), prefs, now) === key),
    })).filter((g) => g.threads.length > 0);
}

/** "14:20" of today and yesterday, "28 Dec" before. */
export function threadTime(
    iso: string,
    prefs: DisplayPrefs,
    now = new Date(),
): string {
    return groupOf(iso, prefs, now) === 'earlier'
        ? new Intl.DateTimeFormat(prefs.locale, {
              day: 'numeric',
              month: 'short',
              timeZone: prefs.timeZone,
          }).format(new Date(iso))
        : formatTime(iso, prefs);
}

/** Chats whose title holds every word of the search. */
export function findThreads<T extends { title: string }>(
    threads: readonly T[],
    search: string,
    locale: string,
): T[] {
    const words = search.toLocaleLowerCase(locale).split(/\s+/).filter(Boolean);
    return threads.filter((t) => {
        const title = t.title.toLocaleLowerCase(locale);
        return words.every((w) => title.includes(w));
    });
}
