/** The campaign list's filters, kept in the page's address. */
export type ListFilter = {
    status: string;
    labels: string[];
    /** Any or all of the labels, or campaigns without one. */
    match: 'any' | 'all' | 'none';
};

export function parseListFilter(
    sp: Record<string, string | undefined>,
    status: string,
    /** The workspace's labels: a deleted one filters nothing. */
    known: string[],
): ListFilter {
    const labels = [...new Set((sp.labels ?? '').split(','))].filter((id) =>
        known.includes(id),
    );
    const match =
        sp.match === 'none' ? 'none' : sp.match === 'all' ? 'all' : 'any';
    return { status, labels: match === 'none' ? [] : labels, match };
}

export const hasLabelFilter = (f: ListFilter) =>
    f.match === 'none' || f.labels.length > 0;

export function listPath(f: ListFilter): string {
    const q: string[] = [];
    if (f.status) q.push(`status=${f.status}`);
    if (f.labels.length > 0) q.push(`labels=${f.labels.join(',')}`);
    if (f.match === 'none' || (f.match === 'all' && f.labels.length > 0))
        q.push(`match=${f.match}`);
    return `/campaigns${q.length > 0 ? `?${q.join('&')}` : ''}`;
}

/** The API's query for one chunk of the list. */
export function listParams(f: ListFilter, cursor?: string): string {
    const q = new URLSearchParams({ limit: '25', sort: 'activity' });
    if (cursor) q.set('cursor', cursor);
    if (f.status) q.set('status', f.status);
    if (f.match === 'none') q.set('label_match', 'none');
    else if (f.labels.length > 0) {
        q.set('label_ids', f.labels.join(','));
        q.set('label_match', f.match);
    }
    return q.toString();
}
