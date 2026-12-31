'use client';

import { useSyncExternalStore } from 'react';
import {
    DONE_MS,
    NO_FACTS,
    oraState,
    type OraFacts,
    type OraState,
} from '@/lib/ora-state';

// The chat (side panel or page) says what happens; the top bar's icon
// listens. One browser tab, nothing stored.
let facts: OraFacts = NO_FACTS;
const listeners = new Set<() => void>();
let doneTimer: ReturnType<typeof setTimeout> | undefined;

/** Changes what the icon knows. A question or news is set the same way. */
export function tellOra(change: Partial<OraFacts>) {
    const next = { ...facts, ...change };
    const keys = Object.keys(next) as (keyof OraFacts)[];
    if (keys.every((k) => next[k] === facts[k])) return;
    facts = next;
    listeners.forEach((l) => l());
}

/** A run ended well: shows for a moment, then the state that fits. */
export function oraDone() {
    clearTimeout(doneTimer);
    tellOra({ done: true });
    doneTimer = setTimeout(() => tellOra({ done: false }), DONE_MS);
}

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
};

export const useOraFacts = () =>
    useSyncExternalStore(
        subscribe,
        () => facts,
        () => NO_FACTS,
    );

/** The state to show; off: what the page knows without the chat. */
export function useOraState(off: boolean): OraState {
    const f = useOraFacts();
    return oraState(off ? { ...f, off } : f);
}
