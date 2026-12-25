'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/confirm';
import { useT } from '@/i18n/client';

type Registry = { set: (id: string, dirty: boolean) => void };
const UnsavedContext = React.createContext<Registry | null>(null);

const LEAVE = 'messora:leave';

/**
 * For code that opens another page itself (keyboard shortcuts, the command
 * palette): false when a guard asks first; it goes on by itself then.
 */
export function mayLeave(href: string): boolean {
    return window.dispatchEvent(
        new CustomEvent(LEAVE, { cancelable: true, detail: href }),
    );
}

/** The part of the Navigation API used here (not in every browser). */
type Traversal = Event & {
    navigationType: string;
    destination: { key: string; url: string };
};
type Navigation = EventTarget & { traverseTo: (key: string) => unknown };

/**
 * Guards a page with unsaved changes (settings, the campaign wizard):
 * closing or reloading the tab asks the browser's question; following a
 * link inside the panel, a shortcut or Back asks the panel's own.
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
            }).then((yes) => {
                asking = false;
                if (!yes) return;
                dirty.current.clear();
                setAny(false);
                go();
            });
        };
        const onLeave = (e: Event) => {
            const href = (e as CustomEvent<string>).detail;
            e.preventDefault();
            leave(() => router.push(href));
        };
        // Back and Forward can only be held where the browser has the
        // Navigation API; elsewhere they leave as before.
        const nav = (window as { navigation?: Navigation }).navigation;
        const onTraverse = (event: Event) => {
            const e = event as Traversal;
            if (e.navigationType !== 'traverse' || !e.cancelable) return;
            if (dirty.current.size === 0) return;
            const to = new URL(e.destination.url);
            if (to.pathname === window.location.pathname) return;
            e.preventDefault();
            leave(() => nav?.traverseTo(e.destination.key));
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
        document.addEventListener('click', onClick, true);
        window.addEventListener(LEAVE, onLeave);
        nav?.addEventListener('navigate', onTraverse);
        return () => {
            window.removeEventListener('beforeunload', onUnload);
            document.removeEventListener('click', onClick, true);
            window.removeEventListener(LEAVE, onLeave);
            nav?.removeEventListener('navigate', onTraverse);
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
