/**
 * A label used inside a sentence: "Team members" → "team members". Only the
 * first letter changes, so "API keys" keeps its capitals, and "İ" becomes a
 * plain "i" in every language. Ora is a name and keeps its capital too.
 */
export function inSentence(label: string): string {
    if (/^(\p{Lu}{2}|Ora(?!\p{L}))/u.test(label)) return label;
    const first = label.charAt(0);
    return (first === 'İ' ? 'i' : first.toLowerCase()) + label.slice(1);
}

/**
 * Text to search in: lower case without Turkish letters and accents, so
 * "istanbul" finds "İstanbul" and "Istanbul" whatever the language.
 */
export function fold(s: string): string {
    return s
        .toLocaleLowerCase('tr')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ı/g, 'i');
}
