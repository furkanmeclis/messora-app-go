'use client';

import { useEffect } from 'react';
import { useT } from '@/i18n/client';

/**
 * Keeps the keyboard's place on the page. A button that is disabled while it
 * saves, or a control an action removes, loses the focus to the document,
 * and a keyboard or screen reader user starts again at the top. It goes back
 * to the control once that can be used again, or, when it is gone, to the
 * nearest thing around it that is still there.
 */
export function FocusKeeper() {
    useEffect(() => {
        let last: HTMLElement | null = null;
        let around: HTMLElement[] = [];
        let timer: ReturnType<typeof setTimeout> | undefined;
        const lost = () =>
            !document.activeElement || document.activeElement === document.body;
        const onFocus = (e: FocusEvent) => {
            last = e.target as HTMLElement;
            around = [];
            for (
                let el = last.parentElement;
                el && el !== document.body;
                el = el.parentElement
            )
                around.push(el);
        };
        // A click beside every control gives the focus up on purpose.
        const onPointer = () => {
            if (!lost()) return;
            last = null;
        };
        const restore = () => {
            if (!last || !lost()) return;
            if (last.isConnected) {
                last.focus({ preventScroll: true });
                return;
            }
            const main = document.querySelector<HTMLElement>('main');
            // Not for a page that was left: the new page starts at its top.
            const near = around.find((el) => el.isConnected);
            last = null;
            if (!near || !main?.contains(near) || near === main) return;
            const next = near.querySelector<HTMLElement>(
                'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled)',
            );
            next?.focus({ preventScroll: true });
        };
        const seen = new MutationObserver(() => {
            if (!last || !lost()) return;
            clearTimeout(timer);
            timer = setTimeout(restore, 60);
        });
        seen.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['disabled'],
        });
        document.addEventListener('focusin', onFocus);
        document.addEventListener('pointerup', onPointer);
        return () => {
            clearTimeout(timer);
            seen.disconnect();
            document.removeEventListener('focusin', onFocus);
            document.removeEventListener('pointerup', onPointer);
        };
    }, []);
    return null;
}

/** The first Tab stop: past the menu, to the page itself. */
export function SkipLink() {
    const t = useT();
    return (
        <a
            href="#page"
            className="fixed top-2 left-2 z-50 -translate-y-16 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground outline-none focus-visible:translate-y-0 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
            {t('shortcuts.skip')}
        </a>
    );
}
