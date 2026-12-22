'use client';

import { useCallback, useSyncExternalStore } from 'react';

// The home's sector-guide row can be hidden; the choice is kept on this
// device only (no server field), per workspace.

const CHANGED = 'messora:sector-row';
/** Hidden in this tab even when storage refuses the write. */
const hiddenHere = new Set<string>();

function key(tenantId: string): string {
    return `messora.home.sector.dismissed.${tenantId}`;
}

function subscribe(onChange: () => void): () => void {
    window.addEventListener('storage', onChange);
    window.addEventListener(CHANGED, onChange);
    return () => {
        window.removeEventListener('storage', onChange);
        window.removeEventListener(CHANGED, onChange);
    };
}

function read(tenantId: string): boolean {
    if (hiddenHere.has(tenantId)) return true;
    try {
        return window.localStorage.getItem(key(tenantId)) === '1';
    } catch {
        return false;
    }
}

/**
 * Whether the user hid the sector-guide row on this device, and the way to
 * hide it. Counted as hidden while rendering on the server, so the row
 * never flashes in and out.
 */
export function useSectorDismissed(tenantId: string): [boolean, () => void] {
    const dismissed = useSyncExternalStore(
        subscribe,
        () => read(tenantId),
        () => true,
    );
    const dismiss = useCallback(() => {
        hiddenHere.add(tenantId);
        try {
            window.localStorage.setItem(key(tenantId), '1');
        } catch {
            // Storage refused (private mode): hidden until a reload.
        }
        window.dispatchEvent(new Event(CHANGED));
    }, [tenantId]);
    return [dismissed, dismiss];
}
