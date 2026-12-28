import type { Schemas } from '@/api/client';
import type { TemplateView } from '@/features/inbox/template-snapshot';
import { parseComponents } from '@/features/inbox/templates';

import {
    resolvePieces,
    shapeOf,
    type MediaHeaderKind,
    type ParamValues,
    type SampleContact,
} from './params';

type Template = Schemas['Template'];

/** One value a person fills in, and the text it stands in. */
export type Slot = {
    /** As in `issuesOf`: "body:1", "button:0", "card:1:body:name", "otp". */
    id: string;
    place: 'header' | 'body' | 'button' | 'otp';
    /** The card's number (from 0) of a carousel. */
    card?: number;
    /** The name in the braces ("1", "first_name"). */
    variable: string;
    /** The text around it: the header, the body or the button's address. */
    text: string;
    /** A button's own text. */
    button?: string;
    /** The value Meta approved the template with. */
    example?: string;
};

/** Every value of a template, in the order the customer reads them. */
export function templateSlots(t: Template): Slot[] {
    const shape = shapeOf(t);
    const p = parseComponents(t.components);
    const ex = (id: string) => shape.examples[id] || undefined;
    if (shape.otp.length)
        return [
            {
                id: 'otp',
                place: 'otp',
                variable: '1',
                text: p.body,
                example: ex('body:1'),
            },
        ];
    const out: Slot[] = [];
    const url = (s: string | undefined) =>
        /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/.exec(s ?? '')?.[1] ?? '1';
    for (const v of shape.headerVars)
        out.push({
            id: `header:${v}`,
            place: 'header',
            variable: v,
            text: p.header ?? '',
            example: ex(`header:${v}`),
        });
    for (const v of shape.bodyVars)
        out.push({
            id: `body:${v}`,
            place: 'body',
            variable: v,
            text: p.body,
            example: ex(`body:${v}`),
        });
    for (const i of shape.urlButtons)
        out.push({
            id: `button:${i}`,
            place: 'button',
            variable: url(p.buttons[i]?.url),
            text: p.buttons[i]?.url ?? '',
            button: p.buttons[i]?.text,
            example: ex(`button:${i}`),
        });
    shape.cards.forEach((c, k) => {
        const card = p.cards[k];
        for (const v of c.bodyVars)
            out.push({
                id: `card:${k}:body:${v}`,
                place: 'body',
                card: k,
                variable: v,
                text: card?.body ?? '',
                example: ex(`card:${k}:body:${v}`),
            });
        for (const i of c.urlButtons)
            out.push({
                id: `card:${k}:button:${i}`,
                place: 'button',
                card: k,
                variable: url(card?.buttons[i]?.url),
                text: card?.buttons[i]?.url ?? '',
                button: card?.buttons[i]?.text,
                example: ex(`card:${k}:button:${i}`),
            });
    });
    return out;
}

const emptyCard = (): ParamValues['cards'][number] => ({
    body: {},
    buttons: {},
});

export function readSlot(v: ParamValues, id: string): string {
    const p = id.split(':');
    if (id === 'otp') return v.otp;
    if (p[0] === 'card') {
        const c = v.cards[Number(p[1])];
        return (
            (p[2] === 'body' ? c?.body[p[3]!] : c?.buttons[Number(p[3])]) ?? ''
        );
    }
    if (p[0] === 'header') return v.header[p[1]!] ?? '';
    if (p[0] === 'body') return v.body[p[1]!] ?? '';
    return v.buttons[Number(p[1])] ?? '';
}

export function writeSlot(
    v: ParamValues,
    id: string,
    value: string,
): ParamValues {
    const p = id.split(':');
    if (id === 'otp') return { ...v, otp: value };
    if (p[0] === 'card') {
        const k = Number(p[1]);
        const cards = Array.from(
            { length: Math.max(v.cards.length, k + 1) },
            (_, i) => v.cards[i] ?? emptyCard(),
        );
        const c = cards[k]!;
        cards[k] =
            p[2] === 'body'
                ? { ...c, body: { ...c.body, [p[3]!]: value } }
                : { ...c, buttons: { ...c.buttons, [Number(p[3])]: value } };
        return { ...v, cards };
    }
    if (p[0] === 'header')
        return { ...v, header: { ...v.header, [p[1]!]: value } };
    if (p[0] === 'body') return { ...v, body: { ...v.body, [p[1]!]: value } };
    return { ...v, buttons: { ...v.buttons, [Number(p[1])]: value } };
}

/** With a library file as the header, or as a carousel card's. */
export function withFile(
    v: ParamValues,
    at: { kind: MediaHeaderKind; card?: number },
    asset: { id: string; name: string },
): ParamValues {
    const media = {
        type: at.kind,
        asset_id: asset.id,
        ...(at.kind === 'document'
            ? { filename: asset.name.slice(0, 240) }
            : {}),
    };
    const { card } = at;
    if (card === undefined) return { ...v, media, mediaName: asset.name };
    const cards = Array.from(
        { length: Math.max(v.cards.length, card + 1) },
        (_, i) => v.cards[i] ?? emptyCard(),
    );
    cards[card] = { ...cards[card]!, media, mediaName: asset.name };
    return { ...v, cards };
}

/**
 * With the library files that stand behind the template itself (its header,
 * its cards): chosen already, like in the panel, and free to change. A
 * server that does not know them, or a file deleted since, leaves the
 * choice to the person.
 */
export function withOwnFiles(t: Template, v: ParamValues): ParamValues {
    if (!t.files?.length) return v;
    const shape = shapeOf(t);
    return t.files.reduce((out, f) => {
        const kind =
            f.card === undefined ? shape.header : shape.cards[f.card]?.header;
        return kind === f.kind
            ? withFile(
                  out,
                  { kind: f.kind, card: f.card },
                  { id: f.asset_id, name: f.name },
              )
            : out;
    }, v);
}

/** The sentence's parts; `variable` is another variable or this one. */
export type SentencePart = { text: string } | { variable: string };

const MAX_SIDE = 90;

/**
 * The sentence a variable stands in, so a person sees what they fill in:
 * from the start of the line or sentence to its end, cut when it is long.
 */
export function sentenceOf(text: string, variable: string): SentencePart[] {
    const at = new RegExp(
        `\\{\\{\\s*${variable.replace(/[^A-Za-z0-9_]/g, '')}\\s*\\}\\}`,
    ).exec(text);
    if (!at) return [{ variable }];
    const end = at.index + at[0].length;
    const starts = [...text.slice(0, at.index).matchAll(/\n|[.!?…]\s+/g)];
    const last = starts.at(-1);
    let from = last ? last.index + last[0].length : 0;
    const stop = /\n|[.!?…](?=\s|$)/.exec(text.slice(end));
    let to = stop
        ? end + stop.index + (stop[0] === '\n' ? 0 : stop[0].length)
        : text.length;
    const cutStart = at.index - from > MAX_SIDE;
    const cutEnd = to - end > MAX_SIDE;
    if (cutStart) {
        const space = text.indexOf(' ', at.index - MAX_SIDE);
        from = space > 0 && space < at.index ? space + 1 : from;
    }
    if (cutEnd) {
        const space = text.lastIndexOf(' ', end + MAX_SIDE);
        to = space > end ? space : to;
    }
    const part = text.slice(from, to);
    const out: SentencePart[] = [];
    let i = 0;
    for (const m of part.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)) {
        if (m.index > i) out.push({ text: part.slice(i, m.index) });
        out.push({ variable: m[1]! });
        i = m.index + m[0].length;
    }
    if (i < part.length) out.push({ text: part.slice(i) });
    if (cutStart) out.unshift({ text: '… ' });
    if (cutEnd) out.push({ text: ' …' });
    return out;
}

export type Resolved = {
    /** What the contact gets; undefined when nothing is filled in. */
    text?: string;
    /** Contact fields without a value and without a fallback. */
    missing: string[];
    /** The fallback was used. */
    fallback?: boolean;
};

/** A value as one contact gets it. */
export function resolveValue(
    value: string,
    contact: SampleContact | undefined,
    fallback: Record<string, string>,
): Resolved {
    if (!value.trim()) return { missing: [] };
    const missing: string[] = [];
    let used = false;
    let text = '';
    for (const p of resolvePieces(value, contact, fallback)) {
        if ('text' in p) text += p.text;
        else if (p.value) {
            text += p.value;
            used ||= Boolean(p.fallback);
        } else missing.push(p.field);
    }
    return {
        text: missing.length ? undefined : text,
        missing,
        ...(used ? { fallback: true } : {}),
    };
}

/**
 * The message one contact gets, for the preview. A value that is not filled
 * in stays as its variable, so a gap is seen.
 */
export function messageView(
    t: Template,
    v: ParamValues,
    contact: SampleContact | undefined,
    /** The address of a library file's content. */
    assetUrl: (assetId: string) => string,
): TemplateView {
    const parsed = parseComponents(t.components);
    const get = (value: string | undefined) =>
        resolveValue(value ?? '', contact, v.fallback).text ?? '';
    const record = (r: Record<string, string>) =>
        Object.fromEntries(Object.entries(r).map(([k, x]) => [k, get(x)]));
    const asset = (m: ParamValues['media']) =>
        m?.asset_id ? assetUrl(m.asset_id) : m?.link;
    const otp = get(v.otp);
    return {
        name: t.name,
        language: t.language,
        category: t.category,
        missing: false,
        reconstructed: false,
        missingParams: false,
        parsed,
        header: record(v.header),
        body: shapeOf(t).otp.length ? { 1: otp } : record(v.body),
        cards: parsed.cards.map((_, k) => record(v.cards[k]?.body ?? {})),
        cardMedia: parsed.cards.map((_, k) => asset(v.cards[k]?.media)),
        mediaSrc: asset(v.media),
        mediaName: v.mediaName,
        ...(v.location
            ? {
                  location: {
                      name: get(v.location.name) || undefined,
                      address: get(v.location.address) || undefined,
                  },
              }
            : {}),
        otp: otp || undefined,
        coupon: get(v.coupon) || undefined,
        expiresAt: v.expirationMs,
    };
}
