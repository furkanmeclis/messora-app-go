import { parseComponents, variablesOf } from './templates.ts';
import type { Template } from './types';

/** What there is to say about a template's category, if anything. */
export type CategoryNews = {
    kind: 'announced' | 'changed';
    from: string;
    to: string;
    /** When an announced change happens, if Meta said so. */
    at?: string;
    /** Messages get dearer: it becomes a marketing template. */
    dearer: boolean;
};

export function categoryNews(
    t: Pick<
        Template,
        | 'category'
        | 'previous_category'
        | 'announced_category'
        | 'announced_category_at'
    >,
): CategoryNews | null {
    const now = t.category.toUpperCase();
    const next = t.announced_category?.toUpperCase();
    if (next && next !== now)
        return {
            kind: 'announced',
            from: now,
            to: next,
            at: t.announced_category_at,
            dearer: next === 'MARKETING',
        };
    const before = t.previous_category?.toUpperCase();
    if (before && before !== now)
        return {
            kind: 'changed',
            from: before,
            to: now,
            dearer: now === 'MARKETING',
        };
    return null;
}

/** The variables that whoever sends the template has to fill in. */
export function variablesKey(components: unknown): string {
    const p = parseComponents(components);
    const urls = (buttons: { url?: string }[]) =>
        buttons.map((b) => variablesOf(b.url).length);
    return JSON.stringify([
        p.headerFormat?.toUpperCase() ?? '',
        variablesOf(p.header).sort(),
        variablesOf(p.body).sort(),
        urls(p.buttons),
        p.cards.map((c) => [variablesOf(c.body).sort(), urls(c.buttons)]),
    ]);
}

const BUTTON_KEYS: Record<string, string[]> = {
    QUICK_REPLY: [],
    URL: ['url', 'example'],
    PHONE_NUMBER: ['phone_number'],
    COPY_CODE: ['example'],
    VOICE_CALL: [],
    FLOW: ['flow_id', 'flow_name', 'flow_action', 'navigate_screen'],
    OTP: [
        'otp_type',
        'autofill_text',
        'supported_apps',
        'zero_tap_terms_accepted',
        'url',
        'example',
    ],
};
const PARTS = [
    'HEADER',
    'BODY',
    'FOOTER',
    'BUTTONS',
    'LIMITED_TIME_OFFER',
    'CAROUSEL',
];
const HEADERS = ['TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT', 'LOCATION'];

type Json = Record<string, unknown>;
const items = (v: unknown) => (Array.isArray(v) ? (v as Json[]) : []);
const upper = (v: unknown) => (typeof v === 'string' ? v.toUpperCase() : '');

/**
 * Whether the builder can hold all of a template. An edit replaces the
 * whole template on Meta, so a part it does not know would be lost.
 */
export function canRebuild(components: unknown): boolean {
    const known = (list: Json[], card: boolean): boolean =>
        list.every((c) => {
            const type = upper(c.type);
            if (!PARTS.includes(type) || (card && type === 'CAROUSEL'))
                return false;
            if (type === 'HEADER')
                return (card ? ['IMAGE', 'VIDEO'] : HEADERS).includes(
                    upper(c.format),
                );
            if (type === 'BUTTONS')
                return items(c.buttons).every((b) => {
                    const keys = BUTTON_KEYS[upper(b.type)];
                    return (
                        !!keys &&
                        Object.keys(b).every(
                            (k) =>
                                k === 'type' ||
                                k === 'text' ||
                                keys.includes(k),
                        )
                    );
                });
            if (type === 'CAROUSEL')
                return items(c.cards).every((x) =>
                    known(items(x.components), true),
                );
            return true;
        });
    return items(components).length > 0 && known(items(components), false);
}
