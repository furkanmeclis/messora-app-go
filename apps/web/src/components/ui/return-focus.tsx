'use client';

import { useLayoutEffect, useRef, useState } from 'react';

/** A control and, when it is inside something, what surrounds it. */
type Place = { control: HTMLElement; around: HTMLElement[] };
/** Where the keyboard was, and behind it the control that opened that. */
type Trail = Place[];

const LAYERS =
    '[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]';
const FOCUSABLE =
    'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled)';

/** What was focused when a dialog opened, by the dialog. */
const openedFrom = new WeakMap<Element, Trail>();

let trail: Trail = [];

/** True when nothing on the page has the focus. */
export function focusLost() {
    return !document.activeElement || document.activeElement === document.body;
}

/** The control that says it opens this dialog, menu or list. */
function triggerOf(layer: Element): HTMLElement | null {
    for (const el of document.querySelectorAll<HTMLElement>(
        '[aria-controls]',
    )) {
        const target = document.getElementById(
            el.getAttribute('aria-controls') ?? '',
        );
        if (target && layer.contains(target) && !layer.contains(el)) return el;
    }
    return null;
}

function trailOf(from: Element | null): Trail {
    const out: Trail = [];
    let at = from instanceof HTMLElement ? from : null;
    while (at && at !== document.body && !out.some((p) => p.control === at)) {
        const around: HTMLElement[] = [];
        let opener: HTMLElement | null = null;
        let before: Trail | undefined;
        for (
            let el = at.parentElement;
            el && el !== document.body;
            el = el.parentElement
        ) {
            around.push(el);
            if (!el.matches(LAYERS)) continue;
            before = openedFrom.get(el);
            opener = before ? null : triggerOf(el);
            if (before || opener) break;
        }
        out.push({ control: at, around });
        if (before) return [...out, ...before];
        at = opener;
    }
    return out;
}

/** Remembers el as the keyboard's place. */
export function rememberPlace(el: Element | null) {
    trail = trailOf(el);
}

function inView(el: HTMLElement) {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
}

/**
 * Puts a lost focus back: on the control that had it, or, when that is gone,
 * on the nearest thing around it, or on what opened the dialog or menu it
 * was in. A control that is disabled for the moment gets it from
 * FocusKeeper once it can be used again.
 */
export function restorePlace() {
    if (!focusLost()) return;
    const main = document.querySelector('main');
    for (const { control, around } of trail) {
        if (control.isConnected) {
            if (control.getClientRects().length === 0) continue; // hidden
            control.focus({ preventScroll: true });
            return;
        }
        const near = around.find((el) => el.isConnected);
        // Not for a page that was left: the new page starts at its top.
        if (!near || near === main) continue;
        if (!main?.contains(near) && !near.closest(LAYERS)) continue;
        const all = [...near.querySelectorAll<HTMLElement>(FOCUSABLE)];
        const next = all.find(inView) ?? all[0];
        if (!next) continue;
        next.focus({ preventScroll: true });
        return;
    }
}

/**
 * Inside a dialog's content: remembers what had the focus before it opened.
 * Radix only goes back to a dialog's own trigger, and most of ours are
 * opened by a key, a menu or a button elsewhere. Pairs with `returnFocus`.
 */
export function RememberOpener() {
    // While rendering, before anything in the dialog takes the focus.
    const [from] = useState(() =>
        typeof document === 'undefined' ? [] : trailOf(document.activeElement),
    );
    const mark = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
        const layer = mark.current?.closest(LAYERS);
        if (layer && from.length > 0) openedFrom.set(layer, from);
    }, [from]);
    return <span ref={mark} hidden />;
}

/** onCloseAutoFocus of a dialog that has a RememberOpener. */
export function returnFocus(e: Event) {
    const from = openedFrom.get(e.target as Element);
    if (e.defaultPrevented || !from) return;
    e.preventDefault();
    // Something else has it already (the next dialog, the reply box).
    if (!focusLost()) return;
    trail = from;
    restorePlace();
}
