// What was typed in the edit of a template Meta did not accept, on its way to
// the page that submits it as a new one. Kept in the browser tab, so a reload
// does not lose it; never on the server, gone with the tab.

const KEY = 'template-copy';

/** Keeps the draft for the copy of `template`; false when the tab cannot. */
export function writeTemplateCopy(
    template: string,
    draft: object,
    to: () => Storage = () => window.sessionStorage,
): boolean {
    try {
        to().setItem(KEY, JSON.stringify({ template, draft }));
        return true;
    } catch {
        return false;
    }
}

/** The draft kept for the copy of `template`. */
export function readTemplateCopy<T extends object>(
    template: string,
    from: () => Storage = () => window.sessionStorage,
): T | null {
    try {
        const v = JSON.parse(from().getItem(KEY) ?? 'null') as {
            template?: unknown;
            draft?: unknown;
        } | null;
        return v?.template === template &&
            v.draft &&
            typeof v.draft === 'object'
            ? (v.draft as T)
            : null;
    } catch {
        return null;
    }
}

export function forgetTemplateCopy(
    from: () => Storage = () => window.sessionStorage,
) {
    try {
        from().removeItem(KEY);
    } catch {
        // Gone with the tab.
    }
}
