import { useEffect, useState, type RefObject } from 'react';

type TextBox = HTMLInputElement | HTMLTextAreaElement;

/**
 * Puts the focus and the caret into a text whose value the same event
 * changed ("insert a variable"): call the result next to setting the value.
 *
 * It happens with the render that shows the new value, before the next key
 * can arrive. Later (an animation frame, a menu that has finished closing)
 * the person may be typing already, and the caret would jump back.
 *
 * A menu that inserts needs modal={false}: an open modal one takes the
 * focus back.
 */
export function useCaret(ref: RefObject<TextBox | null>): (at: number) => void {
    const [caret, setCaret] = useState<{ at: number } | null>(null);
    useEffect(() => {
        if (!caret) return;
        ref.current?.focus();
        ref.current?.setSelectionRange(caret.at, caret.at);
    }, [caret, ref]);
    return (at) => setCaret({ at });
}
