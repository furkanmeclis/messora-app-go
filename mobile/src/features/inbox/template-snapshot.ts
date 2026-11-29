import type { ParsedTemplate, TemplateButton } from './templates';
import type { Schemas } from '@/api/client';

type InboxMessage = Schemas['InboxMessage'];

/**
 * A sent template message as the API returns it (InboxMessage.template):
 * what the customer saw, captured when the message was queued, or rebuilt
 * from the template's current definition for older messages.
 */
export type TemplateSnapshot = NonNullable<InboxMessage['template']>;
type SnapshotText = NonNullable<TemplateSnapshot['body']>;
type SnapshotHeader = NonNullable<TemplateSnapshot['header']>;
type SnapshotButton = NonNullable<TemplateSnapshot['buttons']>[number];

/** What the shared template renderer needs to draw a snapshot. */
export type TemplateView = {
    name: string;
    language: string;
    category?: string;
    /** The template no longer exists: only its name is known. */
    missing: boolean;
    /** Rebuilt from the current definition (may differ from what was sent). */
    reconstructed: boolean;
    /** Some variables have no known value (they show as chips). */
    missingParams: boolean;
    parsed: ParsedTemplate;
    /** Raw texts carry {{n}}; these are the known values by variable. */
    header?: Record<string, string>;
    body?: Record<string, string>;
    cards: Record<string, string>[];
    mediaSrc?: string;
    mediaName?: string;
    cardMedia: (string | undefined)[];
    location?: { name?: string; address?: string };
    otp?: string;
    coupon?: string;
    expiresAt?: number;
};

function button(b: SnapshotButton): TemplateButton {
    return {
        type: b.type.toUpperCase(),
        text: b.text ?? '',
        url: b.url,
        phone_number: b.phone_number,
        example: b.code,
        code: b.code,
        otp_type: b.otp_type?.toUpperCase(),
    };
}

function headerMedia(
    h: SnapshotHeader | undefined,
    mediaUrl: (fileId: string) => string,
    assetUrl?: (assetId: string) => string,
): string | undefined {
    const md = h?.media;
    if (!md) return undefined;
    if (md.file_id) return mediaUrl(md.file_id);
    // A media library file: images are drawn, videos and documents keep
    // their placeholder and file name.
    if (md.asset_id) {
        return h.format === 'IMAGE' && assetUrl
            ? assetUrl(md.asset_id)
            : undefined;
    }
    return md.link || undefined;
}

const text = (t: SnapshotText | undefined) => t?.raw_text ?? t?.text;

/**
 * Maps a snapshot onto the renderer's input. mediaUrl turns a stored
 * file's id into the panel's media proxy address, assetUrl a media library
 * file's id into the library's (headers sent with asset_id).
 */
export function templateView(
    s: TemplateSnapshot,
    mediaUrl: (fileId: string) => string,
    assetUrl?: (assetId: string) => string,
): TemplateView {
    const auth = s.authentication;
    const parsed: ParsedTemplate = {
        headerFormat: s.header?.format,
        header: text(s.header?.text),
        body: text(s.body) ?? '',
        footer: s.footer || undefined,
        buttons: (s.buttons ?? []).map(button),
        cards: (s.cards ?? []).map((c) => ({
            headerFormat: c.header?.format,
            body: text(c.body),
            buttons: (c.buttons ?? []).map(button),
        })),
        lto: s.limited_time_offer && {
            text: s.limited_time_offer.text ?? '',
            hasExpiration: s.limited_time_offer.has_expiration,
        },
        securityRecommendation: auth?.security_recommendation || undefined,
        codeExpirationMinutes: auth?.code_expiration_minutes,
    };
    const loc = s.header?.location;
    return {
        name: s.name,
        language: s.language,
        category: s.category,
        missing: s.source === 'missing',
        reconstructed: s.source === 'reconstructed',
        missingParams: s.missing_params === true,
        parsed,
        header: s.header?.text?.params ?? {},
        body: s.body?.params ?? {},
        cards: (s.cards ?? []).map((c) => c.body?.params ?? {}),
        mediaSrc: headerMedia(s.header, mediaUrl, assetUrl),
        mediaName: s.header?.media?.filename,
        cardMedia: (s.cards ?? []).map((c) =>
            headerMedia(c.header, mediaUrl, assetUrl),
        ),
        location: loc && { name: loc.name, address: loc.address },
        otp: auth?.code || undefined,
        coupon:
            s.buttons?.find((b) => b.type.toUpperCase() === 'COPY_CODE')
                ?.code || undefined,
        expiresAt: s.limited_time_offer?.expiration_time_ms || undefined,
    };
}

/** The name in an old "[template] name" body, if it is one. */
export function legacyTemplateName(body: string): string | undefined {
    const m = /^\[template\] (\S+)$/.exec(body.trim());
    return m?.[1];
}
