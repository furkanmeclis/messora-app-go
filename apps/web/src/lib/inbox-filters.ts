// The inbox's filters: from the address, to the address, to the API.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type InboxFilterState = {
    status: 'open' | 'closed' | 'all';
    /** '' is everyone's. */
    assignee: '' | 'me' | 'unassigned';
    unread: boolean;
    ai: '' | 'ai' | 'waiting_human';
    window: '' | 'open' | 'closing' | 'closed';
    department: string;
    q: string;
};

const pick = <T extends string>(v: string | undefined, of: readonly T[]) =>
    of.find((x) => x === v) ?? '';

/** The filters of an address; unknown values count as "no filter". */
export function parseInboxFilters(
    sp: Record<string, string | undefined>,
): InboxFilterState {
    return {
        status: pick(sp.status, ['closed', 'all'] as const) || 'open',
        assignee: pick(sp.assignee, ['me', 'unassigned'] as const),
        unread: sp.unread === '1' || sp.unread === 'true',
        ai: pick(sp.ai, ['ai', 'waiting_human'] as const),
        window: pick(sp.window, ['open', 'closing', 'closed'] as const),
        department:
            sp.department && UUID.test(sp.department) ? sp.department : '',
        q: (sp.q ?? '').trim().slice(0, 100),
    };
}

/** The address's parameters of these filters (defaults left out). */
export function inboxParams(f: InboxFilterState): URLSearchParams {
    const p = new URLSearchParams();
    if (f.status !== 'open') p.set('status', f.status);
    if (f.assignee) p.set('assignee', f.assignee);
    if (f.unread) p.set('unread', '1');
    if (f.q) p.set('q', f.q);
    if (f.ai) p.set('ai', f.ai);
    if (f.window) p.set('window', f.window);
    if (f.department) p.set('department', f.department);
    return p;
}

/** The inbox's address with these filters (no conversation chosen). */
export function inboxFiltersHref(f: InboxFilterState): string {
    const s = inboxParams(f).toString();
    return s ? `/inbox?${s}` : '/inbox';
}

/** The API's query for these filters. */
export function inboxApiQuery(f: InboxFilterState): URLSearchParams {
    const q = new URLSearchParams({ limit: '50' });
    if (f.status !== 'all') q.set('status', f.status);
    if (f.assignee) q.set('assignee', f.assignee);
    if (f.unread) q.set('unread', 'true');
    if (f.q) q.set('q', f.q);
    if (f.ai) q.set('ai', f.ai);
    if (f.window) q.set('window', f.window);
    if (f.department) q.set('department_id', f.department);
    return q;
}

export type FilterKey = 'status' | 'unread' | 'ai' | 'window' | 'department';

/** The filters of the filter panel that are on (the view and the search
 * show themselves). */
export function activeFilters(f: InboxFilterState): FilterKey[] {
    const on: FilterKey[] = [];
    if (f.status !== 'open') on.push('status');
    if (f.unread) on.push('unread');
    if (f.department) on.push('department');
    if (f.window) on.push('window');
    if (f.ai) on.push('ai');
    return on;
}

const OFF: Pick<InboxFilterState, FilterKey> = {
    status: 'open',
    unread: false,
    ai: '',
    window: '',
    department: '',
};

/** The filters without one of them, or without all of the panel's. */
export function withoutFilter(
    f: InboxFilterState,
    key?: FilterKey,
): InboxFilterState {
    return key ? { ...f, [key]: OFF[key] } : { ...f, ...OFF };
}
