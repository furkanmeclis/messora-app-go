/**
 * Where a sign-in continues: a path on this host only. Anything else (an
 * absolute or protocol-relative address, a backslash some browsers read as
 * a slash, control characters) becomes the home page.
 */
export function safeNext(raw: string | null | undefined): string {
    if (!raw || raw.length > 4000 || !raw.startsWith('/')) return '/';
    if (raw.startsWith('//') || raw.startsWith('/\\')) return '/';
    if (/[\u0000-\u001f\u007f]/.test(raw)) return '/';
    return raw;
}

/** A sign-in page (login, verify, logout) that carries on to next afterwards. */
export function withNext(path: string, next: string | null | undefined) {
    const to = safeNext(next);
    return to === '/' ? path : `${path}?next=${encodeURIComponent(to)}`;
}
