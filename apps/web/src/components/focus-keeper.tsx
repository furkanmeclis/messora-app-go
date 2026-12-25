'use client';

import { useEffect } from 'react';
import {
    focusLost,
    rememberPlace,
    restorePlace,
} from '@/components/ui/return-focus';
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
        let timer: ReturnType<typeof setTimeout> | undefined;
        const onFocus = (e: FocusEvent) => rememberPlace(e.target as Element);
        // A click beside every control gives the focus up on purpose.
        const onPointer = () => {
            if (focusLost()) rememberPlace(null);
        };
        const seen = new MutationObserver(() => {
            if (!focusLost()) return;
            clearTimeout(timer);
            timer = setTimeout(restorePlace, 60);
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
