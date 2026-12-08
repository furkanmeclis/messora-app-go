/**
 * Self-service account deletion: the pure rules of the profile page's
 * deletion form. Unit-tested.
 */

/** The statuses of an account deletion (the admin list's filter). */
export const ACCOUNT_DELETION_STATUSES = [
    'scheduled',
    'running',
    'cancelled',
    'completed',
    'failed',
] as const;

export type AccountDeletionAction = 'leave' | 'transfer' | 'delete';

type Person = { id: string; name: string; email: string };

export type WorkspaceOption = {
    tenant: { id: string; name: string; slug: string };
    role: string;
    sole_owner: boolean;
    actions: AccountDeletionAction[];
    candidates: Person[];
};

export type Choice = { action: AccountDeletionAction; newOwnerId: string };

export type Choices = Record<string, Choice>;

/** The first allowed action of each workspace, with no new owner chosen. */
export function initialChoices(options: WorkspaceOption[]): Choices {
    const out: Choices = {};
    for (const o of options) {
        out[o.tenant.id] = { action: o.actions[0] ?? 'leave', newOwnerId: '' };
    }
    return out;
}

/** The decision for one workspace (its default until one is made). */
export function choiceOf(choices: Choices, o: WorkspaceOption): Choice {
    return (
        choices[o.tenant.id] ?? {
            action: o.actions[0] ?? 'leave',
            newOwnerId: '',
        }
    );
}

/** Every workspace has an allowed action, and a transfer names a candidate. */
export function choicesReady(
    options: WorkspaceOption[],
    choices: Choices,
): boolean {
    return options.every((o) => {
        const c = choices[o.tenant.id];
        if (!c || !o.actions.includes(c.action)) return false;
        if (c.action !== 'transfer') return true;
        return o.candidates.some((p) => p.id === c.newOwnerId);
    });
}

/** The decisions the API takes: one for each workspace the person solely owns. */
export function requestChoices(
    options: WorkspaceOption[],
    choices: Choices,
): {
    tenant_id: string;
    action: AccountDeletionAction;
    new_owner_id?: string;
}[] {
    return options
        .filter((o) => o.sole_owner)
        .map((o) => {
            const c = choices[o.tenant.id];
            const action = c?.action ?? o.actions[0] ?? 'delete';
            return action === 'transfer'
                ? {
                      tenant_id: o.tenant.id,
                      action,
                      new_owner_id: c?.newOwnerId ?? '',
                  }
                : { tenant_id: o.tenant.id, action };
        });
}

/** The workspaces whose data goes with the account. */
export function deletedWorkspaces(
    options: WorkspaceOption[],
    choices: Choices,
): string[] {
    return options
        .filter((o) => choices[o.tenant.id]?.action === 'delete')
        .map((o) => o.tenant.name);
}

/**
 * A deletion the person cancelled by signing in again, shown as a notice
 * for a week afterwards.
 */
export function recentlyCancelled(
    d:
        | {
              status: string;
              cancelled_by?: string | null;
              cancelled_at?: string | null;
          }
        | null
        | undefined,
    now: Date = new Date(),
): boolean {
    if (!d || d.status !== 'cancelled' || d.cancelled_by !== 'signed_in') {
        return false;
    }
    if (!d.cancelled_at) return false;
    const at = new Date(d.cancelled_at).getTime();
    return now.getTime() - at < 7 * 24 * 3600 * 1000;
}
