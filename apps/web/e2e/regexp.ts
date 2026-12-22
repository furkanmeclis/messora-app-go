/** s with every RegExp metacharacter escaped, for use inside new RegExp(). */
export function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const GREETINGS = {
    en: '(Good morning|Good afternoon|Good evening),',
    tr: '(Günaydın|İyi günler|İyi akşamlar)',
};

/**
 * The home page's heading for the signed-in user: a greeting by the hour of
 * the day, then the first name ("Good morning, Ari. 2 things are waiting…",
 * "Günaydın Ari, 2 iş sizi bekliyor").
 */
export function homeHeading(
    firstName: string,
    locale: keyof typeof GREETINGS = 'en',
): RegExp {
    return new RegExp(`^${GREETINGS[locale]} ${escapeRegExp(firstName)}\\b`);
}
