// Departments mode in the inbox: which live rows a member may keep. The
// server decides visibility; this only drops a row at once when a realtime
// event shows it left the member's scope, before the refresh lands.

/** The fields of a conversation.updated event this needs. */
export type DropEvent = {
    conversation_id: string;
    department_id: string | null;
    assignee_id: string | null;
    routing_state: string;
};

export type DropMe = {
    id: string;
    /** The ids of the departments the member belongs to. */
    departments: string[];
    /** conversations.read_all: everything stays. */
    readAll: boolean;
    /** Conversations the member keeps read-only after a transfer. */
    grants?: string[];
};

/** Whether row must leave the list after ev. */
export function shouldDropRow(
    row: { id: string },
    ev: DropEvent,
    me: DropMe,
): boolean {
    if (ev.conversation_id !== row.id || me.readAll) return false;
    if (ev.routing_state === 'pending') return true;
    if (ev.assignee_id === me.id) return false;
    if (me.grants?.includes(row.id)) return false;
    if (ev.department_id === null) {
        // Without a department the usual rule: mine or nobody's.
        return ev.assignee_id !== null;
    }
    return !me.departments.includes(ev.department_id);
}

/** The colour of a member status dot. */
export function statusTone(
    status: 'available' | 'busy' | 'break' | 'offline',
): string {
    switch (status) {
        case 'available':
            return 'bg-emerald-500';
        case 'busy':
            return 'bg-red-500';
        case 'break':
            return 'bg-amber-500';
        default:
            return 'bg-muted-foreground/40';
    }
}
