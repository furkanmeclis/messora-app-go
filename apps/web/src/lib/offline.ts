type Send = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** Whether the request is a server action (Next.js names it in a header). */
export function isServerAction(init?: RequestInit): boolean {
    return new Headers(init?.headers).has('next-action');
}

/** Where an action of an ended session is sent (lib/server/actions.ts). */
export const SIGNED_OUT = '/login?signed_out=1';

/**
 * Whether the action was not carried out because the session had ended: the
 * proxy sent it to the sign-in page, or the action itself did.
 */
export function wasSignedOut(res: Response): boolean {
    if (res.headers.get('x-action-redirect')?.startsWith(SIGNED_OUT))
        return true;
    return res.redirected && new URL(res.url).pathname === '/login';
}

/**
 * send, except that a server action is held back while it cannot be carried
 * out: without a connection until there is one, after a sign-out until the
 * same person is signed in again. Neither was carried out before, so nothing
 * happens twice. Other requests go out at once.
 */
export function holdActions(
    send: Send,
    wait: {
        online: () => boolean;
        untilOnline: () => Promise<void>;
        untilSignedIn: () => Promise<void>;
    },
): Send {
    return async (input, init) => {
        if (!isServerAction(init)) return send(input, init);
        for (;;) {
            if (!wait.online()) await wait.untilOnline();
            const res = await send(input, init);
            if (!wasSignedOut(res)) return res;
            await wait.untilSignedIn();
        }
    };
}
