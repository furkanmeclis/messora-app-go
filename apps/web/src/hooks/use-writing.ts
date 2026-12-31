'use client';

import { useEffect, type RefObject } from 'react';

const FIELDS =
    'textarea, [contenteditable="true"], input:not([type=button], [type=checkbox], [type=radio], [type=submit], [type=range], [type=color], [type=file])';

const isField = (el: EventTarget | null) =>
    el instanceof Element && el.matches(FIELDS);

/** Whether the person has the cursor in a field, outside `card`. */
export const writingBeside = (card: Element | null) =>
    isField(document.activeElement) && !card?.contains(document.activeElement);

/** Runs onWrite when the person goes to write somewhere beside the card. */
export function useWritingBeside(
    card: RefObject<Element | null>,
    onWrite: () => void,
) {
    useEffect(() => {
        const check = (e: FocusEvent) => {
            if (isField(e.target) && !card.current?.contains(e.target as Node))
                onWrite();
        };
        document.addEventListener('focusin', check);
        return () => document.removeEventListener('focusin', check);
    }, [card, onWrite]);
}
