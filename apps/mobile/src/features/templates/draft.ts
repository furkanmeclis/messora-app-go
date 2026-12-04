import type { Schemas } from '@/api/client';
import { parseComponents, variablesOf } from '@/features/inbox/templates';
import type { Translate } from '@/i18n/translate';

/**
 * The template builder's draft and the Meta components JSON built from it,
 * ported from the panel (apps/web/src/app/(panel)/templates/new/draft.ts)
 * for standard templates. Carousels, limited-time offers, authentication
 * templates, location headers, Flow and call buttons stay in the web panel.
 * The server checks Meta's limits again before submitting.
 */

export type HeaderKind = 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';
export type ButtonType = 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE';
export type Category = 'MARKETING' | 'UTILITY';
export type Format = 'POSITIONAL' | 'NAMED';

export type ButtonDraft = {
    key: number;
    type: ButtonType;
    text: string;
    /** URL, phone number or sample code by type. */
    value: string;
    /** Sample of a URL variable. */
    example: string;
};

export type Draft = {
    account_id: string;
    name: string;
    language: string;
    category: Category;
    format: Format;
    headerKind: HeaderKind;
    header: string;
    /** Meta's example handle of a media header (POST /templates/samples…). */
    headerHandle: string;
    /** The library file the handle came from (preview, name). */
    headerAsset?: { id: string; name: string };
    body: string;
    footer: string;
    /** "h:<var>" and "b:<var>" sample values. */
    examples: Record<string, string>;
    buttons: ButtonDraft[];
};

export const LIMITS = {
    header: 60,
    body: 1024,
    footer: 60,
    buttons: 10,
    buttonText: 25,
    url: 2000,
    coupon: 20,
} as const;

/** Per-type maxima, as Meta documents them. */
export const BUTTON_LIMITS: Record<ButtonType, number> = {
    QUICK_REPLY: 10,
    URL: 2,
    PHONE_NUMBER: 1,
    COPY_CODE: 1,
};

export const BUTTON_TYPES: readonly ButtonType[] = [
    'QUICK_REPLY',
    'URL',
    'PHONE_NUMBER',
    'COPY_CODE',
];

export const HEADER_KINDS: readonly HeaderKind[] = [
    'NONE',
    'TEXT',
    'IMAGE',
    'VIDEO',
    'DOCUMENT',
];

export type TemplateDefaults = Schemas['TemplateDefaults'];

/** A new template's starting state, prefilled with the workspace defaults. */
export function emptyDraft(
    account: string,
    defaults?: TemplateDefaults,
): Draft {
    return {
        account_id: account,
        name: '',
        language: defaults?.language || 'tr',
        category: defaults?.category ?? 'MARKETING',
        format: 'POSITIONAL',
        headerKind: 'NONE',
        header: '',
        headerHandle: '',
        body: '',
        footer: defaults?.footer ?? '',
        examples: {},
        buttons: [],
    };
}

/** Whether the builder can open a saved draft's components. */
export function isStandard(components: unknown): boolean {
    const p = parseComponents(components);
    if (p.cards.length || p.lto) return false;
    if (p.headerFormat === 'LOCATION') return false;
    return p.buttons.every((b) =>
        (BUTTON_TYPES as readonly string[]).includes(b.type),
    );
}

function examplesOf(
    c: Record<string, unknown>,
    prefix: 'h' | 'b',
    vars: string[],
    into: Record<string, string>,
) {
    const ex = (c.example ?? {}) as Record<string, unknown>;
    const named = ex[
        prefix === 'h' ? 'header_text_named_params' : 'body_text_named_params'
    ] as { param_name?: string; example?: string }[] | undefined;
    if (Array.isArray(named)) {
        for (const n of named)
            if (n?.param_name)
                into[`${prefix}:${n.param_name}`] = String(n.example ?? '');
        return;
    }
    const list =
        prefix === 'h'
            ? (ex.header_text as unknown[] | undefined)
            : (ex.body_text as unknown[][] | undefined)?.[0];
    if (Array.isArray(list)) {
        const sorted = [...vars].sort((a, b) => Number(a) - Number(b));
        list.forEach((v, i) => {
            const name = sorted[i] ?? String(i + 1);
            into[`${prefix}:${name}`] = String(v);
        });
    }
}

/**
 * A saved template draft as the builder's starting state. The draft's own
 * language, category and footer win over the workspace defaults.
 */
export function draftFromSaved(
    account: string,
    saved: {
        name: string;
        language: string;
        category: string;
        components: Record<string, unknown>[];
    },
    defaults?: TemplateDefaults,
): Draft {
    const d = emptyDraft(account, defaults);
    d.name = saved.name;
    d.language = saved.language;
    if (saved.category === 'MARKETING' || saved.category === 'UTILITY')
        d.category = saved.category;
    let key = 1;
    let hasFooter = false;
    for (const c of saved.components) {
        const type = String(c.type ?? '').toUpperCase();
        if (type === 'HEADER') {
            const f = String(c.format ?? 'TEXT').toUpperCase();
            if ((HEADER_KINDS as readonly string[]).includes(f))
                d.headerKind = f as HeaderKind;
            if (f === 'TEXT' && typeof c.text === 'string') {
                d.header = c.text;
                examplesOf(c, 'h', variablesOf(c.text), d.examples);
            }
            const h = (c.example as { header_handle?: string[] } | undefined)
                ?.header_handle?.[0];
            if (typeof h === 'string') d.headerHandle = h;
        }
        if (type === 'BODY' && typeof c.text === 'string') {
            d.body = c.text;
            examplesOf(c, 'b', variablesOf(c.text), d.examples);
            const ex = c.example as Record<string, unknown> | undefined;
            if (ex?.body_text_named_params) d.format = 'NAMED';
        }
        if (type === 'FOOTER' && typeof c.text === 'string') {
            d.footer = c.text;
            hasFooter = true;
        }
        if (type === 'BUTTONS' && Array.isArray(c.buttons)) {
            for (const raw of c.buttons as Record<string, unknown>[]) {
                const bt = String(raw.type ?? '').toUpperCase() as ButtonType;
                if (!BUTTON_TYPES.includes(bt)) continue;
                const example = Array.isArray(raw.example)
                    ? String(raw.example[0] ?? '')
                    : '';
                d.buttons.push({
                    key: key++,
                    type: bt,
                    text: String(raw.text ?? ''),
                    value:
                        bt === 'URL'
                            ? String(raw.url ?? '')
                            : bt === 'PHONE_NUMBER'
                              ? String(raw.phone_number ?? '')
                              : bt === 'COPY_CODE'
                                ? String(raw.example ?? '')
                                : '',
                    example: bt === 'URL' ? example : '',
                });
            }
        }
    }
    // A draft without a footer keeps none (the default is for new ones).
    if (!hasFooter && saved.components.length) d.footer = '';
    return d;
}

/** The variable "Add variable" inserts next. */
export function nextVariable(body: string, named: boolean): string {
    const vars = variablesOf(body);
    if (!named) {
        const max = Math.max(0, ...vars.map(Number).filter(Number.isFinite));
        return String(max + 1);
    }
    for (let i = 1; ; i++) {
        const v = i === 1 ? 'name' : `value_${i}`;
        if (!vars.includes(v)) return v;
    }
}

/** What a variable often stands for: its name and Meta's example. */
export const VARIABLE_KINDS = ['name', 'order', 'date', 'amount'] as const;
export type VariableKind = (typeof VARIABLE_KINDS)[number];

const NAMES: Record<VariableKind, string> = {
    name: 'name',
    order: 'order_no',
    date: 'date',
    amount: 'amount',
};

/**
 * Puts a variable into the body where the cursor is (at the end without
 * one), with a space where it would touch a word. A known kind brings its
 * example; a named variable its name.
 */
export function insertVariable(
    d: Draft,
    at: number | undefined,
    kind?: VariableKind,
    example = '',
): Draft {
    const used = variablesOf(d.body);
    const own = kind && NAMES[kind];
    const v =
        d.format === 'NAMED' && own && !used.includes(own)
            ? own
            : nextVariable(d.body, d.format === 'NAMED');
    const i = Math.min(at ?? d.body.length, d.body.length);
    const before = d.body.slice(0, i);
    const after = d.body.slice(i);
    const gap = (c: string | undefined) =>
        c && /[\p{L}\p{N}}{]/u.test(c) ? ' ' : '';
    const examples = { ...d.examples };
    if (example) examples[`b:${v}`] = example;
    return {
        ...d,
        body: `${before}${gap(before.slice(-1))}{{${v}}}${gap(after[0])}${after}`,
        examples,
    };
}

/** Renames the variables when numbers become names, or the other way. */
export function withFormat(d: Draft, format: Format): Draft {
    if (format === d.format) return d;
    const examples: Record<string, string> = {};
    const convert = (text: string, prefix: 'h' | 'b') => {
        const to = new Map(
            sortVars(variablesOf(text), d.format === 'NAMED').map((v, i) => [
                v,
                format === 'POSITIONAL'
                    ? String(i + 1)
                    : i === 0
                      ? 'name'
                      : `value_${i + 1}`,
            ]),
        );
        for (const [from, name] of to) {
            const ex = d.examples[`${prefix}:${from}`];
            if (ex) examples[`${prefix}:${name}`] = ex;
        }
        return text.replace(
            /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g,
            (all, v: string) => (to.has(v) ? `{{${to.get(v)}}}` : all),
        );
    };
    const header = convert(d.header, 'h');
    const body = convert(d.body, 'b');
    return { ...d, format, header, body, examples };
}

/** What Meta often rejects, though it is no error: keys of the advice. */
export type Advice = 'edge' | 'adjacent' | 'many' | 'shortLink';

export function adviceOf(d: Draft): Advice[] {
    const out: Advice[] = [];
    const body = d.body.trim();
    const vars = variablesOf(body);
    if (/^\{\{[^}]*\}\}/.test(body) || /\{\{[^}]*\}\}$/.test(body))
        out.push('edge');
    if (/\}\}\s*\{\{/.test(body)) out.push('adjacent');
    const words = body
        .replace(/\{\{[^}]*\}\}/g, ' ')
        .split(/\s+/)
        .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    if (vars.length && words < vars.length * 3) out.push('many');
    const links = [
        body,
        ...d.buttons.map((b) => (b.type === 'URL' ? b.value : '')),
    ];
    if (
        links.some((x) =>
            /\b(bit\.ly|tinyurl\.com|t\.co|goo\.gl|wa\.me|cutt\.ly|is\.gd)\//i.test(
                x,
            ),
        )
    )
        out.push('shortLink');
    return out;
}

export const BUILDER_STEPS = [
    'purpose',
    'message',
    'frame',
    'buttons',
    'review',
] as const;
export type BuilderStep = (typeof BUILDER_STEPS)[number];

/** The step a problem of `validateDraft` is fixed on. */
export function stepOf(field: string): BuilderStep {
    if (field === 'body' || field.startsWith('example-b:')) return 'message';
    if (
        field === 'header' ||
        field === 'footer' ||
        field.startsWith('example-h:')
    )
        return 'frame';
    if (field.startsWith('button')) return 'buttons';
    return 'purpose';
}

function sortVars(vars: string[], named: boolean): string[] {
    return named ? vars : [...vars].sort((a, b) => Number(a) - Number(b));
}

function urlButton(text: string, url: string, example: string) {
    const dyn = variablesOf(url).length > 0;
    return {
        type: 'URL',
        text: text.trim(),
        url: url.trim(),
        ...(dyn ? { example: [example.trim()] } : {}),
    };
}

/** Meta's components JSON for the draft. */
export function buildComponents(d: Draft): Record<string, unknown>[] {
    const named = d.format === 'NAMED';
    const out: Record<string, unknown>[] = [];
    if (d.headerKind === 'TEXT' && d.header.trim()) {
        const text = d.header.trim();
        const vars = variablesOf(text);
        const c: Record<string, unknown> = {
            type: 'HEADER',
            format: 'TEXT',
            text,
        };
        const ex = (v: string) => d.examples[`h:${v}`] ?? '';
        if (vars.length > 0)
            c.example = named
                ? {
                      header_text_named_params: vars.map((v) => ({
                          param_name: v,
                          example: ex(v),
                      })),
                  }
                : { header_text: vars.map(ex) };
        out.push(c);
    } else if (d.headerKind !== 'NONE' && d.headerKind !== 'TEXT') {
        out.push({
            type: 'HEADER',
            format: d.headerKind,
            ...(d.headerHandle
                ? { example: { header_handle: [d.headerHandle] } }
                : {}),
        });
    }
    const body = d.body.trim();
    const bc: Record<string, unknown> = { type: 'BODY', text: body };
    const vars = sortVars(variablesOf(body), named);
    const sample = (v: string) => (d.examples[`b:${v}`] ?? '').trim();
    if (vars.length > 0)
        bc.example = named
            ? {
                  body_text_named_params: vars.map((v) => ({
                      param_name: v,
                      example: sample(v),
                  })),
              }
            : { body_text: [vars.map(sample)] };
    out.push(bc);
    if (d.footer.trim()) out.push({ type: 'FOOTER', text: d.footer.trim() });
    if (d.buttons.length > 0)
        out.push({
            type: 'BUTTONS',
            buttons: d.buttons.map((b) => {
                switch (b.type) {
                    case 'URL':
                        return urlButton(b.text, b.value, b.example);
                    case 'PHONE_NUMBER':
                        return {
                            type: 'PHONE_NUMBER',
                            text: b.text.trim(),
                            phone_number: b.value.trim(),
                        };
                    case 'COPY_CODE':
                        return { type: 'COPY_CODE', example: b.value.trim() };
                    default:
                        return { type: 'QUICK_REPLY', text: b.text.trim() };
                }
            }),
        });
    return out;
}

/** The request of POST /templates for the draft. */
export function createRequest(d: Draft): Schemas['CreateTemplateRequest'] {
    return {
        account_id: d.account_id,
        name: d.name,
        language: d.language.trim(),
        category: d.category,
        parameter_format: d.format,
        components: buildComponents(d),
    };
}

/** The request of POST /template-drafts (no account: drafts are shared). */
export function draftRequest(d: Draft): Schemas['CreateTemplateDraftRequest'] {
    return {
        name: d.name || 'untitled',
        language: d.language.trim() || 'tr',
        category: d.category,
        components: buildComponents(d),
    };
}

/**
 * A template in the shape the preview renders (Schemas['Template']), so the
 * builder shows what the customer will see with the sample values.
 */
export function previewTemplate(d: Draft): Schemas['Template'] {
    return {
        id: 'preview',
        account_id: d.account_id,
        name: d.name || 'template',
        language: d.language,
        category: d.category,
        status: 'DRAFT',
        parameter_format: d.format,
        rejected_reason: '',
        components: buildComponents(d),
    };
}

/** The sample values by variable, for the preview. */
export function sampleValues(d: Draft): {
    header: Record<string, string>;
    body: Record<string, string>;
} {
    const header: Record<string, string> = {};
    const body: Record<string, string> = {};
    for (const [k, v] of Object.entries(d.examples)) {
        if (!v.trim()) continue;
        if (k.startsWith('h:')) header[k.slice(2)] = v;
        if (k.startsWith('b:')) body[k.slice(2)] = v;
    }
    return { header, body };
}

const len = (s: string) => [...s].length;

function checkVariables(
    t: Translate,
    vars: string[],
    named: boolean,
): string | null {
    if (!named) {
        const bad = vars.find((v) => !/^[1-9][0-9]*$/.test(v));
        if (bad)
            return t('templates.validation.positionalNumbers', {
                variable: `{{${bad}}}`,
            });
        const nums = vars.map(Number).sort((a, b) => a - b);
        if (nums.some((n, i) => n !== i + 1))
            return t('templates.validation.positionalOrder');
        return null;
    }
    const bad = vars.find((v) => !/^[a-z_][a-z0-9_]*$/.test(v));
    return bad
        ? t('templates.validation.namedChars', { variable: `{{${bad}}}` })
        : null;
}

/** Problems Meta would reject anyway, keyed by field id. */
export function validateDraft(t: Translate, d: Draft): Record<string, string> {
    const e: Record<string, string> = {};
    const named = d.format === 'NAMED';
    if (!d.account_id) e.account_id = t('templates.validation.chooseAccount');
    if (!/^[a-z0-9_]{1,512}$/.test(d.name))
        e.name = t('templates.validation.name');
    if (d.language.trim().length < 2)
        e.language = t('templates.validation.language');

    if (d.headerKind === 'TEXT') {
        const hv = variablesOf(d.header);
        if (!d.header.trim()) e.header = t('templates.validation.headerText');
        else if (len(d.header) > LIMITS.header)
            e.header = t('templates.validation.max', { max: LIMITS.header });
        else if (hv.length > 1)
            e.header = t('templates.validation.headerOneVariable');
        else {
            const p = checkVariables(t, hv, named);
            if (p) e.header = p;
        }
        for (const v of hv)
            if (!d.examples[`h:${v}`]?.trim())
                e[`example-h:${v}`] = t('templates.validation.exampleRequired');
    }
    if (
        (d.headerKind === 'IMAGE' ||
            d.headerKind === 'VIDEO' ||
            d.headerKind === 'DOCUMENT') &&
        !d.headerHandle
    )
        e.header = t('templates.validation.headerSample');

    if (!d.body.trim()) e.body = t('templates.validation.bodyRequired');
    else if (len(d.body) > LIMITS.body)
        e.body = t('templates.validation.max', { max: LIMITS.body });
    const bodyProblem = checkVariables(t, variablesOf(d.body), named);
    if (bodyProblem) e.body = bodyProblem;
    for (const v of variablesOf(d.body))
        if (!d.examples[`b:${v}`]?.trim())
            e[`example-b:${v}`] = t('templates.validation.exampleRequired');

    if (len(d.footer) > LIMITS.footer)
        e.footer = t('templates.validation.max', { max: LIMITS.footer });
    if (variablesOf(d.footer).length > 0)
        e.footer = t('templates.validation.footerNoVariables');
    if (d.buttons.length > LIMITS.buttons)
        e.buttons = t('templates.validation.tooManyButtons');
    // Quick replies form one block, before or after the others.
    const groups = d.buttons.reduce(
        (n, b, i) =>
            i === 0 ||
            (b.type === 'QUICK_REPLY') !==
                (d.buttons[i - 1]!.type === 'QUICK_REPLY')
                ? n + 1
                : n,
        0,
    );
    if (groups > 2 && d.buttons.some((b) => b.type === 'QUICK_REPLY'))
        e.buttons = t('templates.validation.quickReplyGroup');
    d.buttons.forEach((b, i) => {
        const k = `button-${i}`;
        if (b.type !== 'COPY_CODE' && !b.text.trim())
            e[`${k}-text`] = t('templates.validation.buttonTextRequired');
        else if (len(b.text) > LIMITS.buttonText)
            e[`${k}-text`] = t('templates.validation.max', {
                max: LIMITS.buttonText,
            });
        if (b.type === 'URL') {
            const u = b.value.trim();
            if (!/^https?:\/\/\S+$/.test(u) || len(u) > LIMITS.url)
                e[`${k}-value`] = t('templates.validation.https');
            else if (variablesOf(u).length > 0) {
                if (
                    variablesOf(u).length > 1 ||
                    !/\{\{\s*[A-Za-z0-9_]+\s*\}\}$/.test(u)
                )
                    e[`${k}-value`] = t('templates.validation.urlVariable');
                else if (!b.example.trim())
                    e[`${k}-example`] = t('templates.validation.urlExample');
            }
        }
        if (
            b.type === 'PHONE_NUMBER' &&
            !/^\+?[0-9 ]{7,20}$/.test(b.value.trim())
        )
            e[`${k}-value`] = t('templates.validation.phone');
        if (b.type === 'COPY_CODE') {
            if (!b.value.trim())
                e[`${k}-value`] = t('templates.validation.couponRequired');
            else if (len(b.value.trim()) > LIMITS.coupon)
                e[`${k}-value`] = t('templates.validation.max', {
                    max: LIMITS.coupon,
                });
        }
    });
    return e;
}

/** How many buttons of a type the draft may still add. */
export function canAddButton(d: Draft, type: ButtonType): boolean {
    if (d.buttons.length >= LIMITS.buttons) return false;
    return (
        d.buttons.filter((b) => b.type === type).length < BUTTON_LIMITS[type]
    );
}

/** Template statuses in the order the filter shows them. */
export const STATUSES = [
    'APPROVED',
    'PENDING',
    'REJECTED',
    'PAUSED',
    'DISABLED',
] as const;

export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral';

export function statusTone(status: string): StatusTone {
    switch (status.toUpperCase()) {
        case 'APPROVED':
            return 'success';
        case 'PENDING':
        case 'IN_APPEAL':
            return 'warning';
        case 'REJECTED':
        case 'DISABLED':
            return 'danger';
        default:
            return 'neutral';
    }
}

/** Meta's rejection reason, when there is one to show. */
export function rejectionOf(t: Schemas['Template']): string | undefined {
    const r = t.rejected_reason?.trim();
    if (!r || r.toUpperCase() === 'NONE') return undefined;
    return r;
}
