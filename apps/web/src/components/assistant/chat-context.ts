'use client';

import {
    createContext,
    useContext,
    useEffect,
    useRef,
    type RefObject,
} from 'react';
import { decideKey } from '@/lib/assistant-approval';

/** What the parts of a chat can do with it. */
export type ChatCtx = {
    decide: (callId: string, approve: boolean) => void;
    answer: (questionId: string, optionIds: string[], other: string) => void;
    running: boolean;
    /** The card the shortcuts belong to: the first that waits. */
    waiting: string | null;
    /** Something stands in the message box. */
    writing: () => boolean;
};

export const ChatContext = createContext<ChatCtx>({
    decide: () => {},
    answer: () => {},
    running: false,
    waiting: null,
    writing: () => false,
});

/**
 * ⌘⏎ and ⌘⌫ (Ctrl elsewhere) press the card's visible buttons. They belong to
 * the message box while something stands in it, and to whatever else on the
 * page has the focus.
 */
export function useDecideKeys(
    card: RefObject<HTMLElement | null>,
    active: boolean,
    on: { yes: () => void; no?: () => void },
) {
    const { writing } = useContext(ChatContext);
    const now = useRef({ on, writing });
    useEffect(() => {
        now.current = { on, writing };
    });
    useEffect(() => {
        if (!active) return;
        const press = (e: KeyboardEvent) => {
            const key = decideKey(e);
            const at = e.target as HTMLElement;
            const chat = card.current?.closest(
                '[data-testid="assistant-chat"]',
            );
            if (!key || !chat || e.defaultPrevented) return;
            if (at !== document.body && !chat.contains(at)) return;
            const inCard = card.current!.contains(at);
            const field = at.closest('input, textarea, [contenteditable]');
            // A field of its own keeps ⌘⌫, which deletes a line there.
            if (inCard && field && key === 'no') return;
            if (!inCard && now.current.writing()) return;
            const go = key === 'yes' ? now.current.on.yes : now.current.on.no;
            if (!go) return;
            e.preventDefault();
            e.stopPropagation();
            go();
        };
        window.addEventListener('keydown', press, true);
        return () => window.removeEventListener('keydown', press, true);
    }, [active, card]);
}
