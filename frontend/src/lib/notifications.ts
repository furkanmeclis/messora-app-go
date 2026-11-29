/**
 * Pure helpers of the notification center (components/notification-
 * center.tsx) and the notifications page, free of React for unit tests.
 */

export type NotificationItem = {
    id: string;
    kind: string;
    category: string;
    title: string;
    body: string;
    link: string;
    count: number;
    read: boolean;
    updated_at: string;
};

export type DayGroup = 'today' | 'yesterday' | 'earlier';

/** Groups notifications (newest first) by the local day they changed. */
export function groupByDay<T extends { updated_at: string }>(
    items: T[],
    now: Date,
): { group: DayGroup; items: T[] }[] {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const today = start.getTime();
    const yesterday = today - 24 * 60 * 60 * 1000;
    const out: { group: DayGroup; items: T[] }[] = [];
    for (const it of items) {
        const t = Date.parse(it.updated_at);
        const group: DayGroup =
            t >= today ? 'today' : t >= yesterday ? 'yesterday' : 'earlier';
        const last = out[out.length - 1];
        if (last && last.group === group) last.items.push(it);
        else out.push({ group, items: [it] });
    }
    return out;
}

/** The badge text: nothing at zero, 99+ above 99. */
export function badge(unread: number): string {
    if (!Number.isFinite(unread) || unread <= 0) return '';
    return unread > 99 ? '99+' : String(Math.floor(unread));
}

/**
 * Whether a link of a notification may be opened in the panel: a path of
 * this origin only (the API stores paths, never absolute URLs).
 */
export function safeLink(link: string): string {
    return /^\/(?!\/)/.test(link) ? link : '/notifications';
}

/** Kinds with a realtime event that is worth a toast (live, not re-synced). */
export function shouldToast(e: {
    type: string;
    synced?: boolean;
    coalesced?: unknown;
}): boolean {
    return e.type === 'notification.created' && !e.synced && !e.coalesced;
}

/**
 * Base64url (VAPID public key) to the bytes PushManager.subscribe wants.
 */
export function vapidKeyBytes(key: string): Uint8Array<ArrayBuffer> {
    const pad = '='.repeat((4 - (key.length % 4)) % 4);
    const b64 = (key + pad).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64);
    const out = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
}
