// The inbox's filters: from the address, to the address, to the API.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type InboxFilterState = {
    status: 'open' | 'closed' | 'all';
    /** '' is everyone's; a member's ID is theirs. */
    assignee: '' | 'me' | 'unassigned' | (string & {});
    unread: boolean;
    /** Waiting for an answer, longest first (open conversations). */
    waiting: boolean;
    /** Of those waiting, only the ones that wrote nothing but automatic
     * replies. */
    auto: boolean;
    /** Waiting longer than the company's limit (open conversations). */
    overdue: boolean;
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
        // Only open conversations wait.
        status:
            (sp.waiting !== '1' &&
                sp.overdue !== '1' &&
                sp.ai !== 'waiting_human' &&
                pick(sp.status, ['closed', 'all'] as const)) ||
            'open',
        assignee:
            sp.assignee && UUID.test(sp.assignee)
                ? sp.assignee
                : pick(sp.assignee, ['me', 'unassigned'] as const),
        unread: sp.unread === '1' || sp.unread === 'true',
        waiting: sp.waiting === '1',
        auto: sp.waiting === '1' && sp.auto === '1',
        overdue: sp.overdue === '1',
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
    if (f.waiting) p.set('waiting', '1');
    if (f.waiting && f.auto) p.set('auto', '1');
    if (f.overdue) p.set('overdue', '1');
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
    // A search finds closed conversations too (they are marked in the list).
    if (f.status === 'closed' || (f.status === 'open' && !f.q))
        q.set('status', f.status);
    if (f.assignee) q.set('assignee', f.assignee);
    if (f.unread) q.set('unread', 'true');
    if (f.waiting) q.set('waiting', 'true');
    if (f.waiting && f.auto) q.set('auto_replies', 'true');
    if (f.overdue) q.set('overdue', 'true');
    if (f.q) q.set('q', f.q);
    if (f.ai) q.set('ai', f.ai);
    if (f.window) q.set('window', f.window);
    if (f.department) q.set('department_id', f.department);
    return q;
}

export type FilterKey = 'status' | 'person' | 'ai' | 'window' | 'department';

/** The filters of the filter panel that are on (the view, the search and
 * the buttons under it show themselves). */
export function activeFilters(f: InboxFilterState): FilterKey[] {
    const on: FilterKey[] = [];
    if (f.status !== 'open') on.push('status');
    if (UUID.test(f.assignee)) on.push('person');
    if (f.department) on.push('department');
    if (f.window) on.push('window');
    if (f.ai === 'ai') on.push('ai');
    return on;
}

const OFF: Pick<InboxFilterState, Exclude<FilterKey, 'person'>> = {
    status: 'open',
    ai: '',
    window: '',
    department: '',
};

/** The filters without one of them, or without all of the panel's. */
export function withoutFilter(
    f: InboxFilterState,
    key?: FilterKey,
): InboxFilterState {
    const person = UUID.test(f.assignee) ? { assignee: '' } : {};
    const ai = f.ai === 'waiting_human' ? { ai: f.ai } : {};
    if (key === 'person') return { ...f, ...person };
    return key ? { ...f, [key]: OFF[key] } : { ...f, ...OFF, ...ai, ...person };
}
