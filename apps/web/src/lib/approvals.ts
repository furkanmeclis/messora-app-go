// Approval requests (company approval before a template goes to Meta).

/** What creating a template did: sent to Meta, or waiting for an owner or
 * admin to approve it (202 with an approval request). */
export function templateSubmitOutcome(
    status: number | undefined,
    body: unknown,
): 'submitted' | 'awaiting_approval' {
    if (status === 202) return 'awaiting_approval';
    if (
        status === undefined &&
        typeof body === 'object' &&
        body !== null &&
        'action_type' in body
    ) {
        return 'awaiting_approval';
    }
    return 'submitted';
}

/**
 * The extension an API key scope comes with (null for the core), as the
 * API's departments.ScopeExtension: a scope of an inactive extension
 * cannot be granted.
 */
export function scopeExtension(scope: string): string | null {
    const area = scope.split('.')[0];
    if (
        scope === 'conversations.transfer' ||
        scope === 'conversations.route' ||
        area === 'departments'
    )
        return 'departments';
    if (area === 'tickets') return 'departments-tickets';
    if (area === 'sla') return 'departments-sla';
    return null;
}
