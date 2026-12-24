/**
 * The platform admins page (admin panel → Platform settings): which admin
 * can be removed or added, and whether a reason and a code are complete. The API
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

/** The API's bounds of the reason. */
export const REASON_MIN = 3;
export const REASON_MAX = 500;

/** A reason the API accepts. */
export function isReason(reason: string): boolean {
    const n = [...reason.trim()].length;
    return n >= REASON_MIN && n <= REASON_MAX;
}

/**
 * Why the account at email cannot become an admin (the API's error code),
 * or null. `users` is what the account search found for the address.
 */
export function newAdminProblem(
    email: string,
    users: readonly {
        email: string;
        status: 'active' | 'disabled';
        is_platform_admin: boolean;
    }[],
):
    | 'PLATFORM_ADMIN_NO_ACCOUNT'
    | 'PLATFORM_ADMIN_EXISTS'
    | 'PLATFORM_ADMIN_ACCOUNT_DISABLED'
    | null {
    const want = email.trim().toLowerCase();
    const user = users.find((u) => u.email.toLowerCase() === want);
    if (!user) return 'PLATFORM_ADMIN_NO_ACCOUNT';
    if (user.is_platform_admin) return 'PLATFORM_ADMIN_EXISTS';
    if (user.status !== 'active') return 'PLATFORM_ADMIN_ACCOUNT_DISABLED';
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
