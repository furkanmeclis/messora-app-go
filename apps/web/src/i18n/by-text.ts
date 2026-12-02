const PLACEHOLDER: Record<string, string> = {
    '%d': '(-?\\d+)',
    '%s': '(.+?)',
    '%q': '"(.+?)"',
    '%.1f': '([\\d.]+)',
};

/**
 * Translates the API's English texts by the text itself. Keys are the Go
 * format strings (%d, %s, %q, %.1f, filled as {1}, {2} …); one ending in
 * ": " has an open end that stays as it is. Unknown texts stay English.
 */
export function byText(
    messages: Record<string, string>,
): (message: string) => string {
    const patterns: [RegExp, string][] = Object.entries(messages)
        .filter(([en]) => /%(d|s|q|\.1f)/.test(en) || en.endsWith(': '))
        .map(([en, tr]) => {
            const source = en
                .split(/(%d|%s|%q|%\.1f)/)
                .map(
                    (part) =>
                        PLACEHOLDER[part] ??
                        part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                )
                .join('');
            return en.endsWith(': ')
                ? [new RegExp(`^${source}(.*)$`, 's'), `${tr}{1}`]
                : [new RegExp(`^${source}$`), tr];
        });
    return (message) => {
        const exact = messages[message];
        if (exact) return exact;
        for (const [re, text] of patterns) {
            const m = re.exec(message);
            if (m)
                return text.replace(/\{(\d)\}/g, (_, i: string) => m[+i] ?? '');
        }
        return message;
    };
}
