/**
 * What stands for a word in an avatar: its first letter or digit, or its
 * whole first character when it has neither. Taking a UTF-16 unit instead
 * would cut an emoji in two; half of one does not survive the way from the
 * server, so React then finds another text than it rendered (error 418).
 */
const mark = (word: string) =>
    /[\p{L}\p{N}]/u.exec(word)?.[0] ?? [...word][0] ?? '';

/** The words of a name, without those that are only symbols if it has others. */
function words(name: string): string[] {
    const all = name.trim().split(/\s+/).filter(Boolean);
    const spoken = all.filter((w) => /[\p{L}\p{N}]/u.test(w));
    return spoken.length > 0 ? spoken : all.slice(0, 1);
}

/** The initials of a name for an avatar: first and last word, two letters. */
export function initials(name: string): string {
    const w = words(name);
    const last = w.length > 1 ? mark(w[w.length - 1]!) : '';
    return ((w[0] ? mark(w[0]) : '?') + last).toUpperCase();
}

/** The initials of the first two words, in Turkish capitals. */
export function firstInitials(name: string): string {
    return (
        words(name).slice(0, 2).map(mark).join('').toLocaleUpperCase('tr') ||
        '?'
    );
}
