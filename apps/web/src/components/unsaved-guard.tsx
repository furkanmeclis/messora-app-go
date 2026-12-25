'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/confirm';
import { useT } from '@/i18n/client';

/** What is used of the browser's Navigation API. */
type TraverseEvent = Event & {
    navigationType: string;
    destination: { url: string; index: number };
};
type NavigationLike = EventTarget & {
    currentEntry: { index: number } | null;
};

type Registry = { set: (id: string, dirty: boolean) => void };
const UnsavedContext = React.createContext<Registry | null>(null);

/**
 * Guards a page with unsaved changes (settings, the automation editor):
 * closing or reloading the tab asks the browser's question; following a
 * link inside the panel or going Back asks the panel's own.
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
        const onUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
        };
        const askToLeave = (go: () => void) =>
            void ask({
                title: t('settingsNav.unsavedTitle'),
                description: t('settingsNav.unsavedBody'),
                confirmLabel: t('settingsNav.leave'),
                destructive: true,
            }).then((leave) => {
                if (!leave) return;
                dirty.current.clear();
                setAny(false);
                go();
            });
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
            askToLeave(() => router.push(url.pathname + url.search + url.hash));
        };
        // Back and Forward inside the panel. (Not popstate: the router has
        // left the page by the time that can be heard.)
        const nav = (window as { navigation?: NavigationLike }).navigation;
        const onNavigate = (event: Event) => {
            const e = event as TraverseEvent;
            if (e.navigationType !== 'traverse' || !e.cancelable) return;
            if (dirty.current.size === 0) return;
            const to = new URL(e.destination.url);
            if (to.pathname === window.location.pathname) return;
            const delta = e.destination.index - (nav?.currentEntry?.index ?? 0);
            e.preventDefault();
            askToLeave(() => window.history.go(delta));
        };
        window.addEventListener('beforeunload', onUnload);
        nav?.addEventListener('navigate', onNavigate);
        document.addEventListener('click', onClick, true);
        return () => {
            window.removeEventListener('beforeunload', onUnload);
            nav?.removeEventListener('navigate', onNavigate);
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
