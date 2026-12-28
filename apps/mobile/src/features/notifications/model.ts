import type { Schemas } from '@/api/client';
import type { MessageKey, Translate } from '@/i18n/translate';

/**
 * Pure helpers of the notification center and the preferences screen,
 * free of React so they can be unit-tested.
 */

export type NotificationItem = Schemas['Notification'];
export type Preferences = Schemas['NotificationPreferences'];
export type EventPreference = Schemas['NotificationEventPreference'];
export type Channel = Schemas['NotificationChannel'];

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
        const at = Date.parse(it.updated_at);
        const group: DayGroup =
            at >= today ? 'today' : at >= yesterday ? 'yesterday' : 'earlier';
        const last = out[out.length - 1];
        if (last && last.group === group) last.items.push(it);
        else out.push({ group, items: [it] });
    }
    return out;
}

/** Flattens pages of notifications, dropping repeats (a page shifted). */
export function mergePages(pages: { items: NotificationItem[] }[]) {
    const seen = new Set<string>();
    const out: NotificationItem[] = [];
    for (const p of pages)
        for (const n of p.items) {
            if (seen.has(n.id)) continue;
            seen.add(n.id);
            out.push(n);
        }
    return out;
}

/**
 * Billing lives only in the web panel's owner pages and never in the app:
 * such links are not opened (the notification is only marked read).
 */
export function isBillingLink(link: string): boolean {
    return /^\/(settings\/)?(billing|plan|plans)(\/|\?|$)/.test(link);
}

export function isBillingEvent(e: { kind: string; category: string }) {
    return (
        e.category === 'billing' ||
        e.kind.startsWith('billing.') ||
        e.kind.startsWith('plan.')
    );
}

/**
 * A notification's text for a list: an address becomes its host and the
 * last part of its path, because a long one hides the sentence around it.
 */
export function shortLinks(text: string): string {
    return text.replace(/https?:\/\/[^\s<>"]+/g, (url) => {
        const end = /[.,;:!?)]+$/.exec(url)?.[0] ?? '';
        const m = /^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)/.exec(
            url.slice(0, url.length - end.length),
        );
        if (!m) return url;
        const host = m[1]!;
        const path = m[2]!.replace(/\/$/, '');
        const full = host + path;
        return (full.length <= 32 ? full : `${host}/…`) + end;
    });
}

const CATEGORY_ORDER = [
    'inbox',
    'campaigns',
    'templates',
    'automations',
    'contacts',
    'support',
    'security',
];

/** The preference rows by category (billing left out), in a stable order. */
export function groupEvents(
    events: EventPreference[],
): { category: string; events: EventPreference[] }[] {
    const map = new Map<string, EventPreference[]>();
    for (const e of events) {
        if (isBillingEvent(e)) continue;
        const list = map.get(e.category) ?? [];
        list.push(e);
        map.set(e.category, list);
    }
    const rank = (c: string) => {
        const i = CATEGORY_ORDER.indexOf(c);
        return i < 0 ? CATEGORY_ORDER.length : i;
    };
    return [...map.entries()]
        .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
        .map(([category, list]) => ({ category, events: list }));
}

export const CHANNELS: Channel[] = ['in_app', 'mobile_push', 'push', 'email'];

export function isLocked(e: EventPreference, channel: Channel): boolean {
    return e.locked.includes(channel);
}

/** Flips one channel of one event; locked channels never change. */
export function toggleChannel(
    prefs: Preferences,
    kind: string,
    channel: Channel,
): Preferences {
    return {
        ...prefs,
        events: prefs.events.map((e) =>
            e.kind === kind && !isLocked(e, channel)
                ? { ...e, [channel]: !e[channel] }
                : e,
        ),
    };
}

/** The request body for the whole screen (billing events untouched). */
export function toInput(
    p: Preferences,
): Schemas['NotificationPreferencesInput'] {
    return {
        events: p.events
            .filter((e) => !isBillingEvent(e))
            .map((e) => ({
                kind: e.kind,
                in_app: e.in_app,
                push: e.push,
                mobile_push: e.mobile_push,
                email: e.email,
            })),
        email_digest: p.email_digest,
        mobile_previews: p.mobile_previews,
        quiet_hours: p.quiet_hours,
    };
}

// ── Quiet hours ─────────────────────────────────────────────────────────

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Minutes after midnight for "HH:MM", or null. */
export function parseTime(v: string): number | null {
    const m = HHMM.exec(v.trim());
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
}

export function formatTime(minutes: number): string {
    const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Moves a time by `delta` minutes around the clock, snapped to the step. */
export function stepTime(v: string, delta: number): string {
    const now = parseTime(v) ?? 0;
    const step = Math.abs(delta) || 1;
    const snapped = Math.round(now / step) * step;
    const next = snapped === now ? now + delta : snapped;
    return formatTime(next);
}

/** A window may cross midnight; only an empty window is invalid. */
export function validQuietHours(q: { start: string; end: string }): boolean {
    const s = parseTime(q.start);
    const e = parseTime(q.end);
    return s !== null && e !== null && s !== e;
}

// ── Labels ──────────────────────────────────────────────────────────────

/** A readable label for a kind ("note.mention"), else the kind itself. */
export function kindLabel(t: Translate, kind: string): string {
    const key = `notifications.kinds.${kind.replace(/\./g, '_')}`;
    const v = t(key as MessageKey);
    return v === key ? kind : v;
}

export function categoryLabel(t: Translate, category: string): string {
    const key = `notifications.categories.${category}`;
    const v = t(key as MessageKey);
    return v === key ? t('notifications.categories.other') : v;
}

export function channelLabel(t: Translate, c: Channel): string {
    switch (c) {
        case 'in_app':
            return t('notifications.channelInApp');
        case 'push':
            return t('notifications.channelPush');
        case 'mobile_push':
            return t('notifications.channelMobile');
        case 'email':
            return t('notifications.channelEmail');
    }
}
