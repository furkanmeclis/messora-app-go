'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/confirm';
import { useT } from '@/i18n/client';

/**
 * Warns before unsaved changes are lost: closing or reloading the tab (the
 * browser's own prompt) and following a link inside the panel (the panel's
 * confirm dialog, then the navigation). The App Router has no navigation
 * events, so links are caught in the capture phase before Next sees them.
 */
export function useUnsavedGuard(dirty: boolean) {
    const t = useT();
    const ask = useConfirm();
    const router = useRouter();
    useEffect(() => {
        if (!dirty) return;
        const message = t('admin.settings.leaveUnsaved');
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = message;
        };
        const onClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as HTMLElement | null)?.closest('a[href]');
            if (!(a instanceof HTMLAnchorElement)) return;
            if (a.target && a.target !== '_self') return;
            if (a.hasAttribute('download')) return;
            const url = new URL(a.href, location.href);
            if (url.origin !== location.origin) return;
            if (
                url.pathname === location.pathname &&
                url.search === location.search
            )
                return;
            e.preventDefault();
            e.stopPropagation();
            void ask({
                title: t('admin.settings.unsaved'),
                description: message,
                confirmLabel: t('admin.settings.leave'),
                destructive: true,
            }).then((ok) => {
                if (ok) router.push(url.pathname + url.search + url.hash);
            });
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        document.addEventListener('click', onClick, true);
        return () => {
            window.removeEventListener('beforeunload', onBeforeUnload);
            document.removeEventListener('click', onClick, true);
        };
    }, [dirty, t, ask, router]);
}
