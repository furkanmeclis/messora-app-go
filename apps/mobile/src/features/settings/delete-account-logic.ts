import type { Schemas } from '@/api/client';

/**
 * The pure rules of the delete-account screen (the web panel's
 * src/lib/account-deletion.ts). Unit-tested.
 */
export type WorkspaceOption = Schemas['AccountDeletionWorkspaceOption'];
export type DeletionAction = Schemas['AccountDeletionAction'];
export type Choice = { action: DeletionAction; newOwnerId: string };
export type Choices = Record<string, Choice>;

/** The decision for one workspace (its first allowed action until one is made). */
export function choiceOf(choices: Choices, o: WorkspaceOption): Choice {
    return (
        choices[o.tenant.id] ?? {
            action: o.actions[0] ?? 'leave',
            newOwnerId: '',
        }
    );
}

/** Every workspace has an allowed action, and a transfer names a candidate. */
export function choicesReady(options: WorkspaceOption[], choices: Choices) {
    return options.every((o) => {
        const c = choiceOf(choices, o);
        if (!o.actions.includes(c.action)) return false;
        return (
            c.action !== 'transfer' ||
            o.candidates.some((p) => p.id === c.newOwnerId)
        );
    });
}

/** The decisions the API takes: one for each workspace the person solely owns. */
export function requestChoices(
    options: WorkspaceOption[],
    choices: Choices,
): Schemas['AccountDeletionChoice'][] {
    return options
        .filter((o) => o.sole_owner)
        .map((o) => {
            const c = choiceOf(choices, o);
            return c.action === 'transfer'
                ? {
                      tenant_id: o.tenant.id,
                      action: c.action,
                      new_owner_id: c.newOwnerId,
                  }
                : { tenant_id: o.tenant.id, action: c.action };
        });
}

/** The names of the workspaces deleted with the account. */
export function deletedWorkspaces(
    options: WorkspaceOption[],
    choices: Choices,
) {
    return options
        .filter((o) => choiceOf(choices, o).action === 'delete')
        .map((o) => o.tenant.name);
}

/** A deletion the person cancelled by signing in again, within a week. */
export function recentlyCancelled(
    d: Schemas['AccountDeletion'] | null | undefined,
    now: Date = new Date(),
): boolean {
    if (!d || d.status !== 'cancelled' || d.cancelled_by !== 'signed_in')
        return false;
    if (!d.cancelled_at) return false;
    return now.getTime() - new Date(d.cancelled_at).getTime() < 7 * 86_400_000;
}
