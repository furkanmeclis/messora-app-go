import type { Schemas } from '@/api/client';

type Template = Schemas['Template'];

/**
 * Helpers for Meta's template `components` JSON, ported from the panel
 * (apps/web/src/lib/templates.ts) so the app renders templates the same way.
 * Templates come from Meta, so every field is treated as untrusted input.
 */

export type TemplateButton = {
    type: string;
    text: string;
    url?: string;
    phone_number?: string;
    /** Copy code buttons: the sample code. */
    example?: string;
    /** OTP buttons: COPY_CODE, ONE_TAP or ZERO_TAP. */
    otp_type?: string;
    autofill_text?: string;
    /** Sent messages: the code a copy code or OTP button copied. */
    code?: string;
};

/** One card of a media card carousel. */
export type ParsedCard = {
    headerFormat?: string;
    body?: string;
    buttons: TemplateButton[];
};

export type ParsedTemplate = {
    headerFormat?: string;
    header?: string;
    body: string;
    footer?: string;
    buttons: TemplateButton[];
    /** Limited-time offer component. */
    lto?: { text: string; hasExpiration: boolean };
    cards: ParsedCard[];
    /** Authentication templates: Meta's security line and code expiry. */
    securityRecommendation?: boolean;
    codeExpirationMinutes?: number;
};

const VARIABLE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

function str(v: unknown): string | undefined {
    return typeof v === 'string' ? v : undefined;
}

function parseButtons(v: unknown): TemplateButton[] {
    if (!Array.isArray(v)) return [];
    const out: TemplateButton[] = [];
    for (const b of v) {
        if (!b || typeof b !== 'object') continue;
        const x = b as Record<string, unknown>;
        out.push({
            type: String(x.type ?? '').toUpperCase(),
            text: str(x.text) ?? '',
            url: str(x.url),
            phone_number: str(x.phone_number),
            example: str(x.example),
            otp_type: str(x.otp_type)?.toUpperCase(),
            autofill_text: str(x.autofill_text),
        });
    }
    return out;
}

export function parseComponents(components: unknown): ParsedTemplate {
    const out: ParsedTemplate = { body: '', buttons: [], cards: [] };
    if (!Array.isArray(components)) return out;
    for (const raw of components) {
        if (!raw || typeof raw !== 'object') continue;
        const c = raw as Record<string, unknown>;
        switch (String(c.type ?? '').toUpperCase()) {
            case 'HEADER':
                out.headerFormat = String(c.format ?? 'TEXT').toUpperCase();
                out.header = str(c.text);
                break;
            case 'BODY':
                out.body = str(c.text) ?? '';
                if (c.add_security_recommendation === true)
                    out.securityRecommendation = true;
                break;
            case 'FOOTER':
                out.footer = str(c.text);
                if (typeof c.code_expiration_minutes === 'number')
                    out.codeExpirationMinutes = c.code_expiration_minutes;
                break;
            case 'BUTTONS':
                out.buttons = parseButtons(c.buttons);
                break;
            case 'LIMITED_TIME_OFFER': {
                const o = (c.limited_time_offer ?? {}) as Record<
                    string,
                    unknown
                >;
                out.lto = {
                    text: str(o.text) ?? '',
                    hasExpiration: o.has_expiration === true,
                };
                break;
            }
            case 'CAROUSEL':
                if (Array.isArray(c.cards)) {
                    for (const card of c.cards) {
                        const parsed = parseComponents(
                            (card as Record<string, unknown> | null)
                                ?.components,
                        );
                        out.cards.push({
                            headerFormat: parsed.headerFormat,
                            body: parsed.body || undefined,
                            buttons: parsed.buttons,
                        });
                    }
                }
                break;
        }
    }
    return out;
}

/** Variable names in order of first appearance ("1", "2" or "first_name"). */
export function variablesOf(text: string | undefined): string[] {
    if (!text) return [];
    const seen: string[] = [];
    for (const m of text.matchAll(VARIABLE)) {
        const name = m[1]!;
        if (!seen.includes(name)) seen.push(name);
    }
    return seen;
}

/** What a campaign has to fill in for a template. */
export type TemplateSlots = {
    named: boolean;
    header: string[];
    body: string[];
    /** Indexes (button positions) of URL buttons with a variable. */
    urlButtons: number[];
    /** A non-text header (media or location) needs a value at send time. */
    mediaHeader: boolean;
    /** The file kind of an image, video or document header. */
    headerMediaKind?: 'image' | 'video' | 'document';
};

/** The library kind a header format takes (IMAGE → image …). */
export function headerMediaKindOf(
    format: string | undefined,
): 'image' | 'video' | 'document' | undefined {
    switch (format) {
        case 'IMAGE':
            return 'image';
        case 'VIDEO':
            return 'video';
        case 'DOCUMENT':
            return 'document';
        default:
            return undefined;
    }
}

export function slotsOf(t: Template): TemplateSlots {
    const p = parseComponents(t.components);
    const named = t.parameter_format?.toUpperCase() === 'NAMED';
    const order = (vars: string[]) =>
        named ? vars : [...vars].sort((a, b) => Number(a) - Number(b) || 0);
    return {
        named,
        header:
            p.headerFormat === 'TEXT' || p.headerFormat === undefined
                ? order(variablesOf(p.header))
                : [],
        body: order(variablesOf(p.body)),
        urlButtons: p.buttons
            .map((b, i) => (b.type === 'URL' && hasVariable(b.url) ? i : -1))
            .filter((i) => i >= 0),
        mediaHeader:
            p.headerFormat !== undefined &&
            p.headerFormat !== 'TEXT' &&
            p.headerFormat !== 'NONE',
        headerMediaKind: headerMediaKindOf(p.headerFormat),
    };
}

function hasVariable(s: string | undefined): boolean {
    return !!s && /\{\{\s*[A-Za-z0-9_]+\s*\}\}/.test(s);
}

/** Replaces each {{var}} in text with values[var] when given. */
export function fillVariables(
    text: string,
    values: Record<string, string>,
): string {
    return text.replace(VARIABLE, (m, name: string) => {
        const v = values[name];
        return v ? v : m;
    });
}

/** Templates are sent by name and language; this key identifies one. */
export function templateKey(t: { name: string; language: string }): string {
    return `${t.name}|${t.language}`;
}
