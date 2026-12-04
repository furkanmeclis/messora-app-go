import type { Schemas } from '@/api/client';
import {
    issuesOf,
    paramsFromValues,
    shapeOf,
    type CardValues,
    type ParamValues,
    type TemplateShape,
} from '@/features/templates/params';

import { templateSteps, stepValue, type TemplateStep } from './template-fields';
import { fillVariables, parseComponents } from './templates';

/**
 * Sending one template to one customer. What a template needs and the
 * API's `params` come from `features/templates/params`, as in a campaign;
 * here are the checks of values typed by hand and Meta's own format.
 */

type Template = Schemas['Template'];
type CampaignParams = Schemas['CampaignParams'];

/** Why a template cannot be sent from Messora at all. */
export type Unsendable = 'products' | 'header';

/** Buttons that open a product catalog, which Messora does not manage. */
const PRODUCT_BUTTONS = ['CATALOG', 'MPM', 'SPM', 'ORDER_DETAILS'];
const HEADERS = [
    'NONE',
    'TEXT',
    'IMAGE',
    'VIDEO',
    'DOCUMENT',
    'LOCATION',
] as const;

/** Meta would refuse these: there is nothing a person could fill in. */
export function unsendable(t: Template): Unsendable | null {
    const p = parseComponents(t.components);
    const buttons = [p, ...p.cards].flatMap((x) => x.buttons);
    if (
        buttons.some((b) => PRODUCT_BUTTONS.includes(b.type)) ||
        p.headerFormat === 'PRODUCT' ||
        p.cards.some((c) => c.headerFormat === 'PRODUCT')
    )
        return 'products';
    if (
        (p.headerFormat &&
            !(HEADERS as readonly string[]).includes(p.headerFormat)) ||
        p.cards.some((c) => !['IMAGE', 'VIDEO'].includes(c.headerFormat ?? ''))
    )
        return 'header';
    return null;
}

const trimmed = <K extends string | number>(r: Record<K, string>) =>
    Object.fromEntries(
        Object.entries<string>(r).map(([k, x]) => [k, x.trim()]),
    ) as Record<K, string>;

/** The API's `params`, without the spaces around what was typed. */
export function templateParams(t: Template, v: ParamValues): CampaignParams {
    const card = (c: CardValues): CardValues => ({
        ...c,
        body: trimmed(c.body),
        buttons: trimmed(c.buttons),
    });
    return paramsFromValues(
        {
            ...v,
            header: trimmed(v.header),
            body: trimmed(v.body),
            buttons: trimmed(v.buttons),
            // A hole is a card nothing was filled in for.
            cards: Array.from(v.cards, (c) =>
                card(c ?? { body: {}, buttons: {} }),
            ),
        },
        shapeOf(t),
    );
}

type Component = Record<string, unknown>;

const texts = (v: CampaignParams['body']): Component[] =>
    Array.isArray(v)
        ? v.map((text) => ({ type: 'text', text }))
        : Object.entries(v ?? {}).map(([parameter_name, text]) => ({
              type: 'text',
              parameter_name,
              text,
          }));

/**
 * A library file by its id: the server sends it with a Meta media id of
 * the sending number (images beyond WhatsApp's limits as a prepared copy).
 */
const file = (m: NonNullable<CampaignParams['header_media']>): Component => ({
    type: 'header',
    parameters: [
        {
            type: m.type,
            [m.type]: {
                ...(m.asset_id ? { messora_asset_id: m.asset_id } : {}),
                ...(m.id ? { id: m.id } : {}),
                ...(m.link ? { link: m.link } : {}),
                ...(m.filename ? { filename: m.filename } : {}),
            },
        },
    ],
});

const button = (
    sub_type: string,
    index: number,
    parameter: Component,
): Component => ({
    type: 'button',
    sub_type,
    index: String(index),
    parameters: [parameter],
});

/** `buttons[i]` belongs to button i; an empty text is a fixed button. */
const links = (
    values: string[] | undefined,
    replies: readonly number[] = [],
): Component[] =>
    (values ?? []).flatMap((x, i) =>
        !x
            ? []
            : replies.includes(i)
              ? [button('quick_reply', i, { type: 'payload', payload: x })]
              : [button('url', i, { type: 'text', text: x })],
    );

/**
 * The same values as Meta's `components`, for POST /messages, which takes
 * no `params`. Mirrors the server's `campaigns.Render`.
 */
export function metaComponents(
    p: CampaignParams,
    shape: TemplateShape,
): Component[] {
    const out: Component[] = [];
    if (p.header_media) out.push(file(p.header_media));
    if (p.location)
        out.push({
            type: 'header',
            parameters: [{ type: 'location', location: p.location }],
        });
    if (shape.otp.length) {
        const code = { type: 'text', text: p.otp_code ?? '' };
        out.push(
            { type: 'body', parameters: [code] },
            button('url', shape.otp[0]!, code),
        );
        return out;
    }
    for (const type of ['header', 'body'] as const) {
        const parameters = texts(p[type]);
        if (parameters.length) out.push({ type, parameters });
    }
    if (shape.lto && p.expiration_time_ms)
        out.push({
            type: 'limited_time_offer',
            parameters: [
                {
                    type: 'limited_time_offer',
                    limited_time_offer: {
                        expiration_time_ms: p.expiration_time_ms,
                    },
                },
            ],
        });
    const buttons = links(p.buttons);
    if (shape.copyCode.length && p.coupon_code)
        buttons.push(
            button('copy_code', shape.copyCode[0]!, {
                type: 'coupon_code',
                coupon_code: p.coupon_code,
            }),
        );
    if (shape.flow.length)
        buttons.push(
            button('flow', shape.flow[0]!, {
                type: 'action',
                action: { flow_token: 'unused', ...p.flow },
            }),
        );
    out.push(...buttons.sort((a, b) => Number(a.index) - Number(b.index)));
    if (p.cards?.length)
        out.push({
            type: 'carousel',
            cards: p.cards.map((c, card_index) => {
                const parameters = texts(c.body);
                return {
                    card_index,
                    components: [
                        ...(c.header_media ? [file(c.header_media)] : []),
                        ...(parameters.length
                            ? [{ type: 'body', parameters }]
                            : []),
                        ...links(
                            c.buttons,
                            shape.cards[card_index]?.quickReplies,
                        ),
                    ],
                };
            }),
        });
    return out;
}

/** The text the outbox shows until the sent message comes back. */
export function templatePreview(t: Template, v: ParamValues): string {
    const p = parseComponents(t.components);
    const values = shapeOf(t).otp.length ? { '1': v.otp } : v.body;
    return fillVariables(p.body, values).trim() || t.name;
}

/** Why a value cannot be sent (Meta's rules for template parameters). */
export type FieldError =
    | 'required'
    | 'newline'
    | 'spaces'
    | 'tooLong'
    | 'url'
    | 'coordinates'
    | 'past';

/** Meta: header parameters are short; body parameters at most 1024. */
export const HEADER_PARAM_MAX = 60;
export const BODY_PARAM_MAX = 1024;
/** As the server checks them (campaigns/check.go). */
export const OTP_MAX = 15;
const COPY_CODE_MAX = 20;
const OFFER_CODE_MAX = 15;

export function maxLengthOf(
    kind: TemplateStep['kind'],
    shape: TemplateShape,
): number {
    if (kind === 'header') return HEADER_PARAM_MAX;
    if (kind === 'otp') return OTP_MAX;
    if (kind === 'coupon') return shape.lto ? OFFER_CODE_MAX : COPY_CODE_MAX;
    return BODY_PARAM_MAX;
}

function textError(value: string, max: number): FieldError | null {
    const s = value.trim();
    if (/[\n\t]/.test(s)) return 'newline';
    if (/ {5,}/.test(s)) return 'spaces';
    if (s.length > max) return 'tooLong';
    return null;
}

/**
 * Every step's problem by its key, in the order of the steps. Meta refuses
 * parameters with line breaks, tabs or more than four spaces in a row; a
 * URL button takes the part of the link after the template's fixed prefix,
 * so no spaces; an offer ends in the future.
 */
export function fieldErrors(
    t: Template,
    v: ParamValues,
    now: number,
): Record<string, FieldError> {
    const shape = shapeOf(t);
    const open = new Set(
        issuesOf(v, shape).map((x) =>
            x.kind === 'value'
                ? x.slot
                : x.kind === 'cardMedia'
                  ? `card:${x.card}:media`
                  : x.kind,
        ),
    );
    const check = (s: TemplateStep): FieldError | null => {
        if (open.has(s.key))
            return s.kind === 'location' &&
                v.location?.latitude.trim() &&
                v.location.longitude.trim()
                ? 'coordinates'
                : 'required';
        switch (s.kind) {
            case 'media':
            case 'location':
                return null;
            case 'expiration':
                return (v.expirationMs ?? 0) <= now ? 'past' : null;
            case 'button':
                return /\s/.test(stepValue(s, v).trim()) ? 'url' : null;
            default:
                return textError(stepValue(s, v), maxLengthOf(s.kind, shape));
        }
    };
    const out: Record<string, FieldError> = {};
    for (const s of templateSteps(t)) {
        const e = check(s);
        if (e) out[s.key] = e;
    }
    return out;
}
