'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/confirm';
import { useT } from '@/i18n/client';

type Registry = { set: (id: string, dirty: boolean) => void };
const UnsavedContext = React.createContext<Registry | null>(null);

// The question of the page with unsaved changes; null while there are none.
let question: ((go: () => void) => void) | null = null;

/** Goes on at once, or after asking when the page has unsaved changes. */
export function leavePage(go: () => void) {
    if (question) question(go);
    else go();
}

/**
 * Guards a page with unsaved changes (settings): closing or
 * reloading the tab asks the browser's question; a link inside the panel,
 * the search and the back button ask the panel's own.
 */
export function UnsavedGuard({ children }: { children: React.ReactNode }) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const dirty = React.useRef(new Set<string>());
    const [any, setAny] = React.useState(false);
    const registry = React.useMemo<Registry>(
        () => ({
            set: (id, d) => {
                if (d) dirty.current.add(id);
                else dirty.current.delete(id);
                setAny(dirty.current.size > 0);
            },
        }),
        [],
    );

    React.useEffect(() => {
        if (!any) return;
        let asking = false;
        const leave = (go: () => void) => {
            if (asking) return;
            asking = true;
            void ask({
                title: t('settingsNav.unsavedTitle'),
                description: t('settingsNav.unsavedBody'),
                confirmLabel: t('settingsNav.leave'),
                cancelLabel: t('settingsNav.stay'),
                destructive: true,
            }).then((ok) => {
                asking = false;
                if (!ok) return;
                dirty.current.clear();
                question = null;
                setAny(false);
                go();
            });
        };
        question = leave;
        // Back cannot be refused, so it first reaches a second entry of this
        // same page, where the question is asked.
        const here = window.location.href;
        const hold = () =>
            window.history.pushState(
                { ...window.history.state, unsavedHold: true },
                '',
                here,
            );
        if (!window.history.state?.unsavedHold) hold();
        const onBack = () => {
            if (window.location.href !== here) return;
            hold();
            leave(() => window.history.go(-2));
        };
        const onUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
        };
        const onClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as Element | null)?.closest?.('a[href]');
            if (!(a instanceof HTMLAnchorElement)) return;
            if (a.target === '_blank' || a.hasAttribute('download')) return;
            const url = new URL(a.href, window.location.href);
            if (url.origin !== window.location.origin) return;
            if (url.pathname === window.location.pathname) return;
            e.preventDefault();
            e.stopPropagation();
            leave(() => router.push(url.pathname + url.search + url.hash));
        };
        window.addEventListener('beforeunload', onUnload);
        window.addEventListener('popstate', onBack);
        document.addEventListener('click', onClick, true);
        return () => {
            question = null;
            window.removeEventListener('beforeunload', onUnload);
            window.removeEventListener('popstate', onBack);
            document.removeEventListener('click', onClick, true);
        };
    }, [any, ask, router, t]);

    return (
        <UnsavedContext.Provider value={registry}>
            {children}
        </UnsavedContext.Provider>
    );
}

/** Reports a form's unsaved state to the guard (no-op without one). */
export function useUnsaved(dirty: boolean) {
    const reg = React.useContext(UnsavedContext);
    const id = React.useId();
    React.useEffect(() => {
        if (!reg) return;
        reg.set(id, dirty);
        return () => reg.set(id, false);
    }, [reg, id, dirty]);
}
