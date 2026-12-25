'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Keyboard } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { useT } from '@/i18n/client';
import { goTargets, type NavContext } from './nav';
import { pressedKey } from '@/lib/pressed-key';

function typing(e: KeyboardEvent) {
    const el = e.target as HTMLElement | null;
    if (!el) return false;
    return (
        el.isContentEditable ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) ||
        el.getAttribute('role') === 'combobox' ||
        el.closest('[role="dialog"], [role="menu"], [role="listbox"]') !== null
    );
}

/**
 * The admin panel's keyboard shortcuts: G then a key opens a section (keys
 * from the navigation config), / focuses the page's search, ? lists them.
 */
export function AdminShortcuts({ nav }: { nav: NavContext }) {
    const t = useT();
    const router = useRouter();
    const [help, setHelp] = useState(false);
    const pendingG = useRef(0);
    const items = useMemo(() => goTargets(nav), [nav]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented)
                return;
            if (typing(e)) return;
            const key = pressedKey(e);
            if (!key) return;
            if (e.key === '?') {
                e.preventDefault();
                setHelp(true);
                return;
            }
            if (Date.now() - pendingG.current < 1200) {
                pendingG.current = 0;
                const hit = items.find((i) => i.goKey === key);
                if (hit) {
                    e.preventDefault();
                    router.push(hit.href);
                }
                return;
            }
            if (key === 'g') {
                pendingG.current = Date.now();
                return;
            }
            if (e.key === '/') {
                const search = document.querySelector<HTMLInputElement>(
                    'main input[type="search"], main [data-search]',
                );
                if (search) {
                    e.preventDefault();
                    search.focus();
                    search.select?.();
                }
            }
        };
        const open = () => setHelp(true);
        window.addEventListener('keydown', onKey);
        window.addEventListener('messora:shortcuts-open', open);
        return () => {
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('messora:shortcuts-open', open);
        };
    }, [items, router]);

    const row = (label: string, keys: React.ReactNode) => (
        <li className="flex items-center justify-between gap-4 py-1.5 text-sm">
            <span className="truncate">{label}</span>
            <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                {keys}
            </span>
        </li>
    );
    return (
        <Dialog open={help} onOpenChange={setHelp}>
            <DialogContent
                className="sm:max-w-2xl"
                data-testid="admin-shortcuts"
            >
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Keyboard className="size-5 text-primary" />
                        {t('shortcuts.title')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('shortcuts.description')}
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-6 sm:grid-cols-2">
                    <section>
                        <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                            {t('shortcuts.general')}
                        </h3>
                        <ul className="divide-y">
                            {row(t('shortcuts.focusSearch'), <Kbd>/</Kbd>)}
                            {row(t('shortcuts.help'), <Kbd>?</Kbd>)}
                            {row(t('table.clearSelection'), <Kbd>Esc</Kbd>)}
                        </ul>
                    </section>
                    <section>
                        <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                            {t('shortcuts.navigation')}
                        </h3>
                        <ul className="divide-y">
                            {items.map((item) => (
                                <Fragment key={item.href}>
                                    {row(
                                        t(item.label),
                                        <>
                                            <Kbd>G</Kbd>
                                            <span className="text-[10px]">
                                                {t('shortcuts.then')}
                                            </span>
                                            <Kbd>
                                                {item.goKey.toUpperCase()}
                                            </Kbd>
                                        </>,
                                    )}
                                </Fragment>
                            ))}
                        </ul>
                    </section>
                </div>
            </DialogContent>
        </Dialog>
    );
}
