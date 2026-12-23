/** The initials of a name for an avatar: first and last word, two letters. */
export function initials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    const first = words[0] ?? '';
    const last = words.length > 1 ? (words[words.length - 1] ?? '') : '';
    return ([...first][0] ?? '?').concat([...last][0] ?? '').toUpperCase();
}
