/**
 * Browser errors that are not bugs: a fetch the network dropped (the user
 * navigated away, went offline, the tab slept) or an aborted request. Each
 * browser words it differently and none has a stack, so a report would
 * only be noise in the platform's error list.
 */
const NETWORK_MESSAGES = [
    'Load failed', // Safari
    'Failed to fetch', // Chrome, Edge
    'NetworkError when attempting to fetch resource.', // Firefox
    'The network connection was lost.', // Safari (older)
    'The Internet connection appears to be offline.', // Safari (older)
];

export function isNetworkNoise(reason: unknown): boolean {
    if (!(reason instanceof Error)) return false;
    if (reason.name === 'AbortError') return true;
    return (
        reason.name === 'TypeError' && NETWORK_MESSAGES.includes(reason.message)
    );
}

const STALE_MESSAGES =
    /Failed to load chunk|Loading (?:CSS )?chunk .+ failed|dynamically imported module|Importing a module script failed/i;

/**
 * Whether the page belongs to an earlier version than the server: a deploy
 * replaced the server actions or the script files this tab knows. Not a
 * bug, and only a reload helps.
 */
export function isStaleBuild(reason: unknown): boolean {
    if (!(reason instanceof Error)) return false;
    return (
        reason.name === 'UnrecognizedActionError' ||
        reason.name === 'ChunkLoadError' ||
        STALE_MESSAGES.test(reason.message)
    );
}
