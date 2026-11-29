/**
 * Workspace hosts. Every workspace is reached at its own host: the shared
 * `app.<base>` host, a Kurumsal `<slug>.<base>` host or a custom domain
 * (docs/PHASE-17.md §5). The app talks to `https://<host>/api/v1`.
 */

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/** Hosts reachable over plain HTTP during development only. */
function isDevHost(hostname: string): boolean {
    return (
        hostname === 'localhost' ||
        hostname === '10.0.2.2' || // Android emulator → host machine
        /^127\.\d+\.\d+\.\d+$/.test(hostname) ||
        /^192\.168\.\d+\.\d+$/.test(hostname) ||
        /^10\.\d+\.\d+\.\d+$/.test(hostname)
    );
}

export type WorkspaceHost = {
    /** Host with an optional port, lower case ("acme.messora.tech"). */
    host: string;
    /** Origin the app calls ("https://acme.messora.tech"). */
    origin: string;
};

/**
 * Normalises what a person types ("Acme.Messora.tech/inbox",
 * "https://app.messora.tech") into a host, or null when it is not one.
 * Plain HTTP is accepted only for development hosts and only when
 * `allowInsecure` is set (debug builds).
 */
export function parseWorkspaceHost(
    input: string,
    { allowInsecure = false }: { allowInsecure?: boolean } = {},
): WorkspaceHost | null {
    let text = input.trim().toLowerCase();
    if (!text) return null;
    let scheme: 'https' | 'http' = 'https';
    const m = /^([a-z]+):\/\//.exec(text);
    if (m) {
        if (m[1] !== 'https' && m[1] !== 'http') return null;
        scheme = m[1];
        text = text.slice(m[0].length);
    }
    text = text.split(/[/?#]/, 1)[0] ?? '';
    if (text.includes('@')) return null;
    const [hostname = '', port, ...rest] = text.split(':');
    if (rest.length > 0) return null;
    if (port !== undefined && !/^\d{1,5}$/.test(port)) return null;
    if (port !== undefined && (Number(port) < 1 || Number(port) > 65535))
        return null;
    const dev = isDevHost(hostname);
    const labels = hostname.replace(/\.$/, '').split('.');
    const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
    if (!isIp && hostname !== 'localhost') {
        if (labels.length < 2 || !labels.every((l) => LABEL.test(l)))
            return null;
        if (/^\d+$/.test(labels[labels.length - 1] ?? '')) return null;
    }
    if (isIp && !dev) return null;
    if (dev && !allowInsecure) return null;
    if (scheme === 'http' && !dev) return null;
    // A development server without a scheme is plain HTTP.
    if (dev && !m) scheme = 'http';
    const host = port ? `${labels.join('.')}:${port}` : labels.join('.');
    return { host, origin: `${scheme}://${host}` };
}

export function apiBaseUrl(origin: string): string {
    return `${origin.replace(/\/$/, '')}/api/v1`;
}
