/**
 * What the live notification toasts show (components/live-toasts.tsx), free
 * of React for unit tests. There are two at most: one for customer
 * messages, one for everything else. Each shows one notification, or how
 * many arrived while it is on the screen.
 */
import type { NotificationItem } from './notifications';

export type Slot = 'messages' | 'others';
export type Shown = Record<Slot, NotificationItem[]>;

export const SLOTS: Slot[] = ['messages', 'others'];
export const NOTHING: Shown = { messages: [], others: [] };

export const slotOf = (n: { kind: string }): Slot =>
    n.kind === 'conversation.message' ? 'messages' : 'others';

/** The conversation a notification opens, if it opens one. */
export function conversationOf(link: string): string | null {
    if (!/^\/inbox(\?|$)/.test(link)) return null;
    return new URLSearchParams(link.split('?')[1] ?? '').get('c');
}

/** Whether the panel already shows what the notification is about. */
export function alreadyOpen(
    link: string,
    at: { pathname: string; search: string },
): boolean {
    const c = conversationOf(link);
    return (
        c !== null &&
        at.pathname === '/inbox' &&
        new URLSearchParams(at.search).get('c') === c
    );
}

/** The slots with new notifications (newest first), each in its slot once. */
export function arrived(shown: Shown, items: NotificationItem[]): Shown {
    const out = { ...shown };
    for (const slot of SLOTS) {
        const fresh = items.filter((n) => slotOf(n) === slot);
        if (fresh.length === 0) continue;
        const ids = new Set(fresh.map((n) => n.id));
        out[slot] = [...fresh, ...shown[slot].filter((n) => !ids.has(n.id))];
    }
    return out;
}

/** The slots without a notification read elsewhere (all without an id). */
export function without(shown: Shown, id: string | null): Shown {
    if (id === null) return NOTHING;
    const out = { ...shown };
    for (const slot of SLOTS) {
        if (shown[slot].some((n) => n.id === id))
            out[slot] = shown[slot].filter((n) => n.id !== id);
    }
    return out;
}

export type Tone = 'danger' | 'warning' | 'success' | 'default';

const DANGER =
    /\.(failed|disconnected|rejected|disabled|payment_failed|report_failed|connection_failed|sync_failed|limit_reached|not_resumed)$/;
const WARNING =
    /\.(paused|quality_dropped|category_changed|limit_approaching|payment_due|extension_pause|report_due|waiting|window_closing|unassigned|ai_handoff)$/;
const SUCCESS = /\.(finished|approved|resumed)$/;

/** The colour of a kind: what broke, what needs care, what went well. */
export function toneOf(kind: string): Tone {
    if (DANGER.test(kind)) return 'danger';
    if (WARNING.test(kind)) return 'warning';
    if (SUCCESS.test(kind)) return 'success';
    return 'default';
}
