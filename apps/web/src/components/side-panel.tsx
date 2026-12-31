'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
    ATTACHED,
    Sheet,
    SheetContent,
    SheetDescription,
    SheetTitle,
} from '@/components/ui/sheet';
import { useDock, type Dock } from '@/hooks/use-dock';

const OPENED = 'messora:side-panel';
/** The panel that is open now; the page has room for one. */
let current: string | null = null;

/**
 * Side panels share one place: opening one closes the other. `yields` is
 * for a panel that is open only because it was left open (the pinned
 * assistant after a reload): it gives way to one the address asks for.
 */
export function useOnlySidePanel(
    id: string,
    open: boolean,
    close: () => void,
    yields = false,
) {
    const latest = useRef({ close, yields });
    useEffect(() => {
        latest.current = { close, yields };
    });
    useEffect(() => {
        if (!open) return;
        if (latest.current.yields && current && current !== id) {
            latest.current.close();
            return;
        }
        current = id;
        const other = (e: Event) => {
            if ((e as CustomEvent<string>).detail !== id)
                latest.current.close();
        };
        window.dispatchEvent(new CustomEvent(OPENED, { detail: id }));
        window.addEventListener(OPENED, other);
        return () => {
            window.removeEventListener(OPENED, other);
            if (current === id) current = null;
        };
    }, [id, open]);
}

/**
 * A rounded panel at the right edge: beside the page, which moves over and
 * stays in use, or over it where there is no room (beside: false). Not
 * `pinned`, it floats over the page and a click outside or Escape closes it.
 */
export function SidePanel({
    dock,
    beside,
    open,
    onClose,
    title,
    description,
    testId,
    pinned = true,
    children,
}: {
    dock: Dock;
    beside: boolean;
    open: boolean;
    onClose: () => void;
    title: string;
    description?: string;
    testId: string;
    pinned?: boolean;
    children: ReactNode;
}) {
    const [el, setEl] = useState<HTMLElement | null>(null);
    useDock(dock, el, pinned);
    const latest = useRef(onClose);
    useEffect(() => {
        latest.current = onClose;
    });
    useEffect(() => {
        if (!el || !beside || pinned) return;
        const onPointer = (e: PointerEvent) => {
            const target = e.target;
            // The root is the target while an open list blocks the page: the
            // click closes that list only.
            if (
                target instanceof Element &&
                target !== document.documentElement &&
                !el.contains(target) &&
                !target.closest(ATTACHED)
            )
                latest.current();
        };
        const onKey = (e: KeyboardEvent) => {
            if (
                e.key === 'Escape' &&
                !e.defaultPrevented &&
                !document.querySelector('[role="listbox"],[role="menu"]')
            )
                latest.current();
        };
        document.addEventListener('pointerdown', onPointer);
        document.addEventListener('keydown', onKey, true);
        return () => {
            document.removeEventListener('pointerdown', onPointer);
            document.removeEventListener('keydown', onKey, true);
        };
    }, [el, beside, pinned]);
    if (beside) {
        if (!open) return null;
        return (
            <aside
                ref={setEl}
                tabIndex={-1}
                aria-label={title}
                data-testid={testId}
                className="fixed inset-y-2 right-2 z-40 flex w-[26rem] flex-col overflow-hidden rounded-xl border bg-card text-sm text-card-foreground shadow-sm outline-none xl:w-[28rem]"
            >
                {children}
            </aside>
        );
    }
    return (
        <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
            <SheetContent
                side="right"
                showCloseButton={false}
                className="w-full gap-0 bg-card p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[30rem]"
                data-testid={testId}
            >
                <SheetTitle className="sr-only">{title}</SheetTitle>
                <SheetDescription className="sr-only">
                    {description ?? title}
                </SheetDescription>
                {children}
            </SheetContent>
        </Sheet>
    );
}
