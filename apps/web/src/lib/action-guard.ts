/**
 * Keeps what a person typed when a save cannot reach the server.
 *
 * A Server Action whose request fails throws in the page: the error screen
 * replaces the form and the text in it is gone. Two causes are ordinary
 * (no connection, an ended session), and in both the action did not run.
 * So the request waits, the form stays as it is, and the same request goes
 * out once the cause is gone.
 */

type Fetch = typeof fetch;

export type GuardDeps = {
    fetch: Fetch;
    online: () => boolean;
    /** Resolves once the browser is online again. */
    whenOnline: (waiting: 'save' | 'page') => Promise<void>;
    /**
     * Asks the person to sign in again; false when they gave up (or signed
     * in as somebody else, whose request this is not).
     */
    signIn: () => Promise<boolean>;
};

/** Whether the request runs a Server Action (Next.js sets the header). */
export function isActionRequest(input: unknown, init?: RequestInit): boolean {
    const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    return headers.has('next-action');
}

/**
 * Whether the request loads or refreshes the page's content. When it fails,
 * Next.js opens the address anew, and without a connection the browser's
 * error page replaces everything, typed text included.
 */
export function isPageRequest(input: unknown, init?: RequestInit): boolean {
    const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    return (
        headers.has('rsc') &&
        !headers.has('next-action') &&
        !headers.has('next-router-prefetch') &&
        !headers.has('next-router-segment-prefetch')
    );
}

/** Whether the answer sends the browser to the sign-in page. */
export function endedSession(res: Response): boolean {
    // The edge proxy redirects a request without a cookie …
    if (res.redirected && isLogin(res.url)) return true;
    // … an action redirects when the API refuses the session (runAction).
    const to = res.headers.get('x-action-redirect');
    return to !== null && isLogin(to.split(';')[0]!);
}

/** The bare sign-in page: "/login?account_deleted=1" is a goodbye. */
function isLogin(url: string): boolean {
    const u = new URL(url, 'http://panel.invalid');
    const q = [...u.searchParams.keys()];
    return (
        u.pathname === '/login' &&
        q.every((k) => k === 'next' || k === 'signed_out')
    );
}

export function guardedFetch(deps: GuardDeps): Fetch {
    return async (input, init) => {
        while (isPageRequest(input, init)) {
            if (!deps.online()) await deps.whenOnline('page');
            try {
                return await deps.fetch(input, init);
            } catch (e) {
                // Loading can be repeated: nothing is changed by it.
                if (deps.online() || init?.signal?.aborted) throw e;
            }
        }
        if (!isActionRequest(input, init)) return deps.fetch(input, init);
        for (;;) {
            if (!deps.online()) await deps.whenOnline('save');
            const res = await deps.fetch(input, init);
            if (!endedSession(res) || !(await deps.signIn())) return res;
        }
    };
}
