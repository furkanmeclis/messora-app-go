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
    return out;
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
    if (slots.urlButtons.length)
        out.buttons = slots.urlButtons.map((i) => v.buttons[i]?.trim() ?? '');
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
