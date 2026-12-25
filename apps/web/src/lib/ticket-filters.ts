// The ticket list's filters: from the address, to the address, to the API.

const STATUSES = [
    'open',
    'waiting_customer',
    'waiting_internal',
    'resolved',
    'closed',
];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const UUID = /^[0-9a-f-]{36}$/;

export type TicketFilters = {
    status: string;
    priority: string;
    department: string;
    /** '' everyone's, 'me' or 'unassigned'. */
    assignee: '' | 'me' | 'unassigned';
    /** '1': only those past their resolution target. */
    overdue: '' | '1';
};

/** The filters of an address; unknown values count as "no filter". */
export function parseTicketFilters(
    sp: Record<string, string | undefined>,
): TicketFilters {
    const one = (v: string | undefined, of: string[]) =>
        v && of.includes(v) ? v : '';
    return {
        status: one(sp.status, STATUSES),
        priority: one(sp.priority, PRIORITIES),
        department:
            sp.department && UUID.test(sp.department) ? sp.department : '',
        assignee:
            // ?mine=1 is how older links say "mine".
            sp.assignee === 'me' || sp.mine === '1'
                ? 'me'
                : sp.assignee === 'unassigned'
                  ? 'unassigned'
                  : '',
        overdue: sp.overdue === '1' ? '1' : '',
    };
}

/** The list's address with these filters. */
export function ticketsHref(f: TicketFilters): string {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/tickets?${s}` : '/tickets';
}

/** The API's query for these filters. */
export function ticketQuery(f: TicketFilters): URLSearchParams {
    const q = new URLSearchParams({ limit: '50' });
    if (f.status) q.set('status', f.status);
    if (f.priority) q.set('priority', f.priority);
    if (f.department) q.set('department_id', f.department);
    if (f.assignee) q.set('assignee', f.assignee);
    if (f.overdue) q.set('overdue', 'true');
    return q;
}
