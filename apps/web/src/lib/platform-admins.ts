/**
 * The platform admins page (admin panel → Platform settings): which admin
 * can be removed, and whether a confirmation code is complete. The API
 * enforces the same rules in its transaction; the page only explains them.
 */

export type AdminRow = {
    id: string;
    status: 'active' | 'disabled';
    is_self: boolean;
};

/** Why an admin cannot be removed, or null when they can. */
export function removeBlock(
    admin: AdminRow,
    all: readonly AdminRow[],
): 'self' | 'last' | null {
    if (admin.is_self) return 'self';
    const active = all.filter((a) => a.status === 'active');
    if (admin.status === 'active' && active.length <= 1) return 'last';
    return null;
}

/** A six-digit authenticator code. */
export function isTotpCode(code: string): boolean {
    return /^\d{6}$/.test(code);
}

/** Keeps the digits of what was typed into the code field (six at most). */
export function codeInput(value: string): string {
    return value.replace(/\D/g, '').slice(0, 6);
}
