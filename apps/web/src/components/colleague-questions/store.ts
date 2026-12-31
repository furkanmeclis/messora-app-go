'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { ColleagueQuestion } from '@/lib/colleague-questions';

// The questions of the open tab: the panel's layout reads them, the cards in
// the chat and on the page show them. Nothing is stored.
type State = {
    list: readonly ColleagueQuestion[];
    /** Chats on the screen: they show the cards themselves. */
    chats: number;
    drafts: Readonly<Record<string, string>>;
};
const EMPTY: State = { list: [], chats: 0, drafts: {} };
let state = EMPTY;
const listeners = new Set<() => void>();

function set(change: Partial<State>) {
    state = { ...state, ...change };
    listeners.forEach((l) => l());
}

export function reloadColleagueQuestions(): Promise<void> {
    return fetch('/bff/colleague-questions', { cache: 'no-store' })
        .then((r) => r.json() as Promise<{ data?: ColleagueQuestion[] }>)
        .then(({ data }) => {
            if (Array.isArray(data)) set({ list: data });
        })
        .catch(() => {});
}

/** What the member types stays, whatever happens to the card. */
export const keepDraft = (id: string, text: string) =>
    set({ drafts: { ...state.drafts, [id]: text } });

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
};

export const useColleagueQuestions = () =>
    useSyncExternalStore(
        subscribe,
        () => state,
        () => EMPTY,
    );

/** A chat is on the screen for as long as the caller is. */
export function useChatOnScreen() {
    useEffect(() => {
        set({ chats: state.chats + 1 });
        return () => set({ chats: state.chats - 1 });
    }, []);
}
