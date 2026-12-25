// A new campaign that was left before it was saved, kept in the browser tab:
// leaving the page for a moment does not lose it. Never on the server (a
// stored draft needs a template and an audience), gone with the tab.

const keyOf = (member: string) => `campaign-draft:${member}`;

export function readCampaignDraft<T>(
    member: string,
    from: () => Storage = () => window.sessionStorage,
): Partial<T> | null {
    try {
        const v: unknown = JSON.parse(from().getItem(keyOf(member)) ?? 'null');
        return v && typeof v === 'object' ? (v as Partial<T>) : null;
    } catch {
        return null;
    }
}

/** Keeps the wizard's values; null forgets them. */
export function writeCampaignDraft<
    T extends { params: { mediaPreview?: string } },
>(
    member: string,
    values: T | null,
    to: () => Storage = () => window.sessionStorage,
) {
    try {
        if (!values) {
            to().removeItem(keyOf(member));
            return;
        }
        // The preview of an uploaded file does not outlive the page.
        const params = { ...values.params, mediaPreview: undefined };
        to().setItem(keyOf(member), JSON.stringify({ ...values, params }));
    } catch {
        // A full or blocked storage only loses the convenience.
    }
}
