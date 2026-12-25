import { useRef } from 'react';

type Handlers = {
    onOpenAutoFocus?: (e: Event) => void;
    onCloseAutoFocus?: (e: Event) => void;
};

/**
 * Gives the keyboard back to where it was when a dialog closes. Radix only
 * does so for a dialog with a trigger of its own; one opened by a shortcut,
 * a menu or a question from code would drop the focus to the page's top.
 */
export function useReturnFocus({
    onOpenAutoFocus,
    onCloseAutoFocus,
}: Handlers): Required<Handlers> {
    const from = useRef<Element | null>(null);
    return {
        onOpenAutoFocus: (e) => {
            from.current = document.activeElement;
            onOpenAutoFocus?.(e);
        },
        onCloseAutoFocus: (e) => {
            onCloseAutoFocus?.(e);
            const el = from.current;
            from.current = null;
            if (e.defaultPrevented) return;
            if (
                el instanceof HTMLElement &&
                el !== document.body &&
                el.isConnected
            ) {
                e.preventDefault();
                el.focus();
            }
        },
    };
}
