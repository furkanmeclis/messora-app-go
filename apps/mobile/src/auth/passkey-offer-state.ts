import { useSyncExternalStore } from 'react';

/**
 * The workspace a password just signed in to, for the one-time passkey
 * offer. In memory only: the offer belongs to the sign-in, which also counts
 * as the confirmation the server asks for before it adds a passkey.
 */
let signedIn: string | null = null;
const listeners = new Set<() => void>();

function set(next: string | null) {
    if (signedIn === next) return;
    signedIn = next;
    listeners.forEach((l) => l());
}

export function passwordSignedIn(workspaceId: string) {
    set(workspaceId);
}

export function clearPasswordSignIn() {
    set(null);
}

export function usePasswordSignIn(): string | null {
    return useSyncExternalStore(
        (l) => {
            listeners.add(l);
            return () => listeners.delete(l);
        },
        () => signedIn,
    );
}
