/** s with every RegExp metacharacter escaped, for use inside new RegExp(). */
export function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The home page's heading for the signed-in user: a greeting by the hour of
 * the day, then the first name ("Good morning, Ari. 2 things are waiting…").
 */
export function homeHeading(firstName: string): RegExp {
    return new RegExp(
        `^Good (morning|afternoon|evening), ${escapeRegExp(firstName)}\\b`,
    );
}
