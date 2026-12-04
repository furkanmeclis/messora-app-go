import type { Schemas } from '@/api/client';

import {
    fillVariables,
    parseComponents,
    slotsOf,
    type TemplateSlots,
} from './templates';

export type TemplateValues = {
    header: Record<string, string>;
    body: Record<string, string>;
    /** By button position (URL buttons with a variable). */
    buttons: Record<number, string>;
    /** The library file of an image, video or document header. */
    headerMedia?: HeaderMedia;
};

export type HeaderMedia = {
    type: 'image' | 'video' | 'document';
    assetId: string;
    name: string;
};

export const emptyValues = (): TemplateValues => ({
    header: {},
    body: {},
    buttons: {},
});

/** Every slot the person must fill before the template can be sent. */
export function missingSlots(
    slots: TemplateSlots,
    v: TemplateValues,
): string[] {
    const out: string[] = [];
    for (const k of slots.header)
        if (!v.header[k]?.trim()) out.push(`header.${k}`);
    for (const k of slots.body) if (!v.body[k]?.trim()) out.push(`body.${k}`);
    for (const i of slots.urlButtons)
        if (!v.buttons[i]?.trim()) out.push(`button.${i}`);
    if (slots.headerMediaKind && v.headerMedia?.type !== slots.headerMediaKind)
        out.push('header.media');
    return out;
}

/**
 * Button values as the API takes them, in a template and in a carousel
 * card: `buttons[i]` belongs to button i, and a button without a value
 * (a quick reply, a phone number, a fixed link) is an empty text.
 */
export function positions(
    at: readonly number[],
    values: Record<number, string>,
): string[] | undefined {
    if (!at.length) return undefined;
    return Array.from({ length: Math.max(...at) + 1 }, (_, i) =>
        at.includes(i) ? (values[i]?.trim() ?? '') : '',
    );
}

/**
 * The API's `params` for a template (CampaignParams): positional templates
 * send arrays in variable order ("1", "2", …), named ones a map.
 */
export function templateParams(
    t: Schemas['Template'],
    v: TemplateValues,
): Schemas['CampaignParams'] | undefined {
    const slots = slotsOf(t);
    const pick = (keys: string[], values: Record<string, string>) =>
        slots.named
            ? Object.fromEntries(keys.map((k) => [k, values[k]?.trim() ?? '']))
            : keys.map((k) => values[k]?.trim() ?? '');
    const out: Schemas['CampaignParams'] = {};
    if (slots.header.length) out.header = pick(slots.header, v.header);
    if (slots.body.length) out.body = pick(slots.body, v.body);
    const buttons = positions(slots.urlButtons, v.buttons);
    if (buttons) out.buttons = buttons;
    if (slots.headerMediaKind && v.headerMedia)
        out.header_media = {
            type: v.headerMedia.type,
            asset_id: v.headerMedia.assetId,
            ...(v.headerMedia.type === 'document'
                ? { filename: v.headerMedia.name.slice(0, 240) }
                : {}),
        };
    return Object.keys(out).length ? out : undefined;
}

/**
 * Meta's `components` for POST /messages (which takes the raw parameter
 * list rather than `params`): header and body texts, and the URL buttons'
 * suffixes. Named templates name each parameter.
 */
export function metaComponents(
    t: Schemas['Template'],
    v: TemplateValues,
): Record<string, unknown>[] {
    const slots = slotsOf(t);
    const param = (name: string, values: Record<string, string>) => ({
        type: 'text',
        text: values[name]?.trim() ?? '',
        ...(slots.named ? { parameter_name: name } : {}),
    });
    const out: Record<string, unknown>[] = [];
    const media = v.headerMedia;
    if (slots.headerMediaKind && media)
        out.push({
            type: 'header',
            parameters: [
                {
                    type: media.type,
                    // The library file by id: the server sends it with a
                    // Meta media id of the sending number (images beyond
                    // WhatsApp's limits as a prepared copy).
                    [media.type]: {
                        messora_asset_id: media.assetId,
                        ...(media.type === 'document'
                            ? { filename: media.name.slice(0, 240) }
                            : {}),
                    },
                },
            ],
        });
    if (slots.header.length)
        out.push({
            type: 'header',
            parameters: slots.header.map((k) => param(k, v.header)),
        });
    if (slots.body.length)
        out.push({
            type: 'body',
            parameters: slots.body.map((k) => param(k, v.body)),
        });
    for (const i of slots.urlButtons)
        out.push({
            type: 'button',
            sub_type: 'url',
            index: String(i),
            parameters: [{ type: 'text', text: v.buttons[i]?.trim() ?? '' }],
        });
    return out;
}

/** The text the outbox shows until the sent message comes back. */
export function templatePreview(
    t: Schemas['Template'],
    v: TemplateValues,
): string {
    const p = parseComponents(t.components);
    const body = fillVariables(p.body, v.body).trim();
    return body || t.name;
}

/** Why a value cannot be sent (Meta's rules for template parameters). */
export type FieldError = 'required' | 'newline' | 'spaces' | 'tooLong' | 'url';

/** Meta: header parameters are short; body parameters at most 1024. */
export const HEADER_PARAM_MAX = 60;
export const BODY_PARAM_MAX = 1024;

function textError(v: string | undefined, max: number): FieldError | null {
    const s = v?.trim() ?? '';
    if (!s) return 'required';
    if (/[\n\t]/.test(s)) return 'newline';
    if (/ {5,}/.test(s)) return 'spaces';
    if (s.length > max) return 'tooLong';
    return null;
}

/**
 * Every field's problem, keyed like `missingSlots` ("body.1", "header.1",
 * "button.0", "header.media"). Meta refuses parameters with line breaks,
 * tabs or more than four spaces in a row; a URL button takes the part of
 * the link after the template's fixed prefix, so no spaces.
 */
export function fieldErrors(
    slots: TemplateSlots,
    v: TemplateValues,
): Record<string, FieldError> {
    // In the order of the form: the first problem is the first field shown.
    const out: Record<string, FieldError> = {};
    if (slots.headerMediaKind && v.headerMedia?.type !== slots.headerMediaKind)
        out['header.media'] = 'required';
    for (const k of slots.header) {
        const e = textError(v.header[k], HEADER_PARAM_MAX);
        if (e) out[`header.${k}`] = e;
    }
    for (const k of slots.body) {
        const e = textError(v.body[k], BODY_PARAM_MAX);
        if (e) out[`body.${k}`] = e;
    }
    for (const i of slots.urlButtons) {
        const s = v.buttons[i]?.trim() ?? '';
        if (!s) out[`button.${i}`] = 'required';
        else if (/\s/.test(s)) out[`button.${i}`] = 'url';
    }
    return out;
}
