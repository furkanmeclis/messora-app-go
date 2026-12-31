'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * Where the feedback engine and the assistant's chat meet (docs/SUPPORT.md
 * "In the assistant's chat"). The chat says that it finished a piece of work
 * and keeps a place under its last answer; whether there is an invitation,
 * and which, stays with the engine. No model is asked, nothing is stored in
 * the chat.
 */
let place: HTMLElement | null = null;
const watchers = new Set<() => void>();
let offer: (() => void) | null = null;

/** The engine: what to do when the assistant finished something. */
export function onAssistantWork(fn: () => void): () => void {
    offer = fn;
    return () => {
        if (offer === fn) offer = null;
    };
}

/** The chat: the assistant has just finished something. */
export const assistantWorked = () => offer?.();

/** The place in the open chat, or null while there is none. */
export function useChatPlace(): HTMLElement | null {
    return useSyncExternalStore(
        (l) => {
            watchers.add(l);
            return () => watchers.delete(l);
        },
        () => place,
        () => null,
    );
}

/** The place itself, under the last answer. */
export function FeedbackPlace({ hidden }: { hidden: boolean }) {
    const ref = useCallback((el: HTMLDivElement | null) => {
        if (!el) return;
        place = el;
        watchers.forEach((l) => l());
        return () => {
            if (place === el) place = null;
            watchers.forEach((l) => l());
        };
    }, []);
    return <div ref={ref} hidden={hidden} className="pb-3 pl-10" />;
}
