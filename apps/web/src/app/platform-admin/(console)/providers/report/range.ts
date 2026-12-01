const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The report's query from the page's URL: known parameters only. */
export function reportQuery(sp: Record<string, string | undefined>): string {
    const q = new URLSearchParams();
    if (sp.from && DATE.test(sp.from)) q.set('from', sp.from);
    if (sp.to && DATE.test(sp.to)) q.set('to', sp.to);
    if (
        sp.group_by === 'day' ||
        sp.group_by === 'week' ||
        sp.group_by === 'month'
    )
        q.set('group_by', sp.group_by);
    return q.size ? `?${q}` : '';
}
