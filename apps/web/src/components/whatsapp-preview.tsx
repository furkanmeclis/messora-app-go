'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import {
    Check,
    CheckCheck,
    Copy,
    ExternalLink,
    FileText,
    Gift,
    Image as ImageIcon,
    List,
    ListChecks,
    MapPin,
    Phone,
    PhoneCall,
    Play,
    Reply,
} from 'lucide-react';
import { useT } from '@/i18n/client';
import {
    parseComponents,
    remaining,
    resolvePieces,
    type ParamValues,
    type ParsedTemplate,
    type SampleContact,
    type TemplateButton,
} from '@/lib/templates';
import { parseWhatsApp, safeHref, type WaNode } from '@/lib/wa-format';
import { cn } from '@/lib/utils';
import { findRanges, splitRanges } from '@/lib/template-search';
import { Highlight, MARK } from '@/components/highlight';
import { safeMediaSrc } from '@/lib/media-url';

const VARIABLE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/** at: where the run starts in the text a person reads. */
type Leaf = (text: string, key: string, at: number) => ReactNode[];

/** The text a person reads: what renderNodes gives to its leaves. */
function plainText(nodes: WaNode[]): string {
    return nodes
        .map((n) => ('children' in n ? plainText(n.children) : n.text))
        .join('');
}

/** Renders WhatsApp's formatting; plain text runs go through leaf. */
function renderNodes(
    nodes: WaNode[],
    key: string,
    leaf: Leaf,
    from = 0,
): ReactNode[] {
    return nodes.map((n, i) => {
        const at = from + plainText(nodes.slice(0, i)).length;
        const k = `${key}-${i}`;
        switch (n.kind) {
            case 'text':
                return <Fragment key={k}>{leaf(n.text, k, at)}</Fragment>;
            case 'bold':
                return (
                    <strong key={k}>
                        {renderNodes(n.children, k, leaf, at)}
                    </strong>
                );
            case 'italic':
                return <em key={k}>{renderNodes(n.children, k, leaf, at)}</em>;
            case 'strike':
                return <s key={k}>{renderNodes(n.children, k, leaf, at)}</s>;
            case 'mono':
            case 'code':
                return (
                    <code
                        key={k}
                        className={cn(
                            'font-mono text-[0.85em]',
                            n.kind === 'code' &&
                                'rounded bg-black/5 px-1 dark:bg-white/10',
                        )}
                    >
                        {leaf(n.text, k, at)}
                    </code>
                );
            case 'link': {
                const href = safeHref(n.href);
                return href ? (
                    <a
                        key={k}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-[#027eb5] underline underline-offset-2 dark:text-[#53bdeb]"
                    >
                        {leaf(n.text, k, at)}
                    </a>
                ) : (
                    <Fragment key={k}>{leaf(n.text, k, at)}</Fragment>
                );
            }
        }
    });
}

const NO_WORDS: string[] = [];

type Labels = (field: string) => string;

/**
 * Template text as WhatsApp shows it: formatting applied to the whole
 * text, each {{variable}} replaced by its value or, when unknown, a chip.
 */
function Filled({
    text,
    values,
    contact,
    fallback,
    label,
    prefix,
    words = NO_WORDS,
}: {
    text: string;
    values?: Record<string, string>;
    contact?: SampleContact;
    fallback?: Record<string, string>;
    label: Labels;
    prefix: string;
    words?: string[];
}) {
    const parsed = parseWhatsApp(text);
    const shown = plainText(parsed);
    const ranges = findRanges(shown, words);
    const leaf: Leaf = (run, key, at) => {
        const plain = (from: number, to: number) =>
            ranges.length === 0
                ? run.slice(from, to)
                : splitRanges(shown, ranges, at + from, at + to).map((p, i) =>
                      p.hit ? (
                          <mark key={`${key}m${from}-${i}`} className={MARK}>
                              {p.text}
                          </mark>
                      ) : (
                          p.text
                      ),
                  );
        const hit = (from: number, to: number) =>
            ranges.some((r) => r.start < at + to && r.end > at + from);
        const nodes: ReactNode[] = [];
        let last = 0;
        let n = 0;
        for (const m of run.matchAll(VARIABLE)) {
            if (m.index! > last) nodes.push(plain(last, m.index!));
            const name = m[1]!;
            const value = values?.[name];
            const k = `${key}v${n++}`;
            if (!value?.trim()) {
                nodes.push(
                    <span
                        key={k}
                        className={cn(
                            'rounded bg-black/10 px-1 font-mono text-[0.8em] dark:bg-white/15',
                            hit(m.index!, m.index! + m[0].length) && MARK,
                        )}
                        data-unfilled
                    >
                        {`{{${name}}}`}
                    </span>,
                );
            } else {
                nodes.push(
                    <Fragment key={k}>
                        {resolvePieces(value, contact, fallback).map((p, j) =>
                            'text' in p ? (
                                <Fragment key={j}>{p.text}</Fragment>
                            ) : p.value ? (
                                <span
                                    key={j}
                                    className={cn(
                                        'underline decoration-dotted underline-offset-2',
                                        p.fallback && 'decoration-amber-500',
                                    )}
                                    title={label(p.field)}
                                >
                                    {p.value}
                                </span>
                            ) : (
                                <span
                                    key={j}
                                    className="rounded bg-emerald-500/15 px-1 text-[0.85em] font-medium text-emerald-800 dark:text-emerald-300"
                                >
                                    {label(p.field)}
                                </span>
                            ),
                        )}
                    </Fragment>,
                );
            }
            last = m.index! + m[0].length;
        }
        if (last < run.length) nodes.push(plain(last, run.length));
        return nodes;
    };
    return <>{renderNodes(parsed, prefix, leaf)}</>;
}

/** What the shared renderer draws: a parsed template and its values. */
export type TemplateContent = {
    parsed: ParsedTemplate;
    /** Values in the campaign format; placeholders are resolved. */
    params?: ParamValues;
    /** Plain values by variable. */
    header?: Record<string, string>;
    body?: Record<string, string>;
    /** Carousel cards' body values, by card. */
    cards?: Record<string, string>[];
    contact?: SampleContact;
    mediaSrc?: string;
    mediaName?: string;
    category?: string;
    expiresAt?: number;
    coupon?: string;
    otp?: string;
    location?: { name?: string; address?: string };
    cardMedia?: (string | undefined)[];
    /** Folded words of a search to highlight (searchWords). */
    words?: string[];
};

/**
 * One template message: media header, limited-time offer, text header,
 * body, footer, the time line (chrome), buttons and carousel cards. Used
 * by the builder's preview and the inbox bubble alike, so they never
 * diverge. interactive makes URL buttons open in a new tab and copy code
 * buttons copy; everything else stays inert.
 */
export function TemplateMessage({
    content,
    chrome,
    interactive = false,
    bubbleClassName,
    top,
}: {
    content: TemplateContent;
    chrome?: ReactNode;
    interactive?: boolean;
    bubbleClassName?: string;
    /** Rendered first inside the bubble (the inbox's meta line). */
    top?: ReactNode;
}) {
    const t = useT();
    const {
        parsed: p,
        params,
        contact,
        mediaName,
        category,
        cardMedia,
        words,
    } = content;
    // Only URLs that load media reach src and href (no javascript: links).
    const mediaSrc = safeMediaSrc(content.mediaSrc);
    const label: Labels = (field) =>
        field.startsWith('attr:')
            ? field.slice(5)
            : field.startsWith('offer_')
              ? t('params.offerField', { field: field.slice(6) })
              : t(`params.fields.${field as 'name'}`);
    const header = params?.header ?? content.header;
    const body = params?.body ?? content.body;
    const format = p.headerFormat?.toUpperCase();
    const auth =
        category?.toUpperCase() === 'AUTHENTICATION' ||
        p.buttons.some((b) => b.type === 'OTP');
    const otp = content.otp ?? (params?.otp || undefined);
    const code =
        content.coupon ??
        (params?.coupon || undefined) ??
        p.buttons.find((b) => b.type === 'COPY_CODE')?.example;
    const ends = content.expiresAt ?? params?.expirationMs;
    const location = content.location ?? params?.location;
    return (
        <>
            <div
                className={cn(
                    'relative overflow-hidden text-[0.875rem] leading-snug',
                    bubbleClassName,
                )}
            >
                {top}
                {format === 'IMAGE' && (
                    <ImageHeader
                        src={mediaSrc}
                        label={t('params.media.image')}
                    />
                )}
                {format === 'VIDEO' &&
                    (mediaSrc ? (
                        <video
                            src={mediaSrc}
                            muted
                            controls={interactive}
                            className="m-1 mb-0 aspect-video w-[calc(100%-0.5rem)] rounded-md bg-black object-cover"
                        />
                    ) : (
                        <MediaPlaceholder
                            icon={<Play />}
                            text={t('params.media.video')}
                        />
                    ))}
                {format === 'DOCUMENT' && (
                    <DocumentHeader
                        src={interactive ? mediaSrc : undefined}
                        name={mediaName || t('params.media.document')}
                    />
                )}
                {format === 'LOCATION' && (
                    <div
                        className="m-1 mb-0 overflow-hidden rounded-md bg-[repeating-linear-gradient(45deg,#d9e7d4_0_12px,#e6efe1_12px_24px)] dark:bg-[repeating-linear-gradient(45deg,#1e2d24_0_12px,#24352a_12px_24px)]"
                        data-testid="preview-location"
                    >
                        <div className="flex aspect-[1.91/1] items-center justify-center">
                            <MapPin className="size-8 fill-red-500 text-red-700" />
                        </div>
                        {(location?.name || location?.address) && (
                            <div className="bg-white/80 px-2 py-1 text-xs dark:bg-black/40">
                                {location.name && (
                                    <p className="font-medium">
                                        {location.name}
                                    </p>
                                )}
                                {location.address && (
                                    <p className="text-[#667781]">
                                        {location.address}
                                    </p>
                                )}
                            </div>
                        )}
                        {!location?.name && !location?.address && (
                            <p className="bg-white/80 px-2 py-1 text-center text-xs text-[#667781] dark:bg-black/40">
                                {t('params.media.location')}
                            </p>
                        )}
                    </div>
                )}
                {p.lto && (
                    <OfferRow
                        text={p.lto.text}
                        words={words}
                        hasExpiration={p.lto.hasExpiration}
                        ends={ends}
                        code={code}
                    />
                )}
                <div className="space-y-1 px-2.5 pt-1.5 pb-1">
                    {format === 'TEXT' && p.header && (
                        <p
                            className="font-semibold break-words"
                            data-testid="template-header"
                        >
                            <Filled
                                text={p.header}
                                values={header}
                                contact={contact}
                                fallback={params?.fallback}
                                label={label}
                                prefix="h"
                                words={words}
                            />
                        </p>
                    )}
                    {auth && !p.body ? (
                        <p
                            className="break-words whitespace-pre-wrap"
                            data-testid="template-body"
                        >
                            <strong>{otp || '123456'}</strong>{' '}
                            {t('templates.preview.otpBody')}
                            {p.securityRecommendation &&
                                ` ${t('templates.preview.otpSecurity')}`}
                        </p>
                    ) : p.body ? (
                        <p
                            className="break-words whitespace-pre-wrap"
                            data-testid="template-body"
                        >
                            <Filled
                                text={p.body}
                                values={body}
                                contact={contact}
                                fallback={params?.fallback}
                                label={label}
                                prefix="b"
                                words={words}
                            />
                        </p>
                    ) : p.cards.length === 0 ? (
                        <p className="text-[#667781] italic">
                            {t('templates.preview.noBody')}
                        </p>
                    ) : null}
                    {(p.footer ||
                        (auth && p.codeExpirationMinutes !== undefined)) && (
                        <p
                            className="text-xs text-[#667781] dark:text-[#8696a0]"
                            data-testid="template-footer"
                        >
                            {p.footer && !auth ? (
                                <Highlight text={p.footer} words={words} />
                            ) : (
                                t('templates.preview.otpExpiry', {
                                    minutes: p.codeExpirationMinutes ?? 10,
                                })
                            )}
                        </p>
                    )}
                    {chrome}
                </div>
                {p.buttons.length > 0 && (
                    <PreviewButtons
                        buttons={p.buttons}
                        words={words}
                        urlValues={params?.buttons}
                        interactive={interactive}
                        code={otp ?? code}
                    />
                )}
            </div>
            {p.cards.length > 0 && (
                <ul
                    className="mt-1.5 flex max-w-full snap-x gap-2 overflow-x-auto pb-1"
                    data-testid="preview-cards"
                >
                    {p.cards.map((c, k) => (
                        <li
                            key={k}
                            className="w-44 shrink-0 snap-start overflow-hidden rounded-lg bg-white text-[0.8125rem] text-[#111b21] shadow-sm dark:bg-[#202c33] dark:text-[#e9edef]"
                            data-testid="template-card"
                        >
                            {c.headerFormat === 'VIDEO' ? (
                                cardMedia?.[k] ? (
                                    <video
                                        src={cardMedia[k]}
                                        muted
                                        controls={interactive}
                                        className="m-1 mb-0 aspect-[1.91/1] w-[calc(100%-0.5rem)] rounded-md bg-black object-cover"
                                    />
                                ) : (
                                    <MediaPlaceholder
                                        icon={<Play />}
                                        text={t('params.media.video')}
                                    />
                                )
                            ) : (
                                <ImageHeader
                                    src={
                                        cardMedia?.[k] ??
                                        params?.cards[k]?.mediaPreview ??
                                        params?.cards[k]?.media?.link
                                    }
                                    label={t('params.media.image')}
                                />
                            )}
                            {c.body && (
                                <p className="px-2 pt-1.5 pb-1 break-words whitespace-pre-wrap">
                                    <Filled
                                        text={c.body}
                                        values={
                                            params?.cards[k]?.body ??
                                            content.cards?.[k]
                                        }
                                        contact={contact}
                                        fallback={params?.fallback}
                                        label={label}
                                        prefix={`c${k}`}
                                        words={words}
                                    />
                                </p>
                            )}
                            {c.buttons.length > 0 && (
                                <PreviewButtons
                                    buttons={c.buttons}
                                    words={words}
                                    urlValues={params?.cards[k]?.buttons}
                                    interactive={interactive}
                                />
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}

/**
 * A template as WhatsApp shows it: chat background, bubble, media header,
 * formatting, buttons, and the special components (location map,
 * limited-time offer with its countdown, copy code, carousel cards,
 * one-time password). With params and a sample contact, variables show the
 * values that contact would receive.
 */
export function WhatsAppPreview({
    components,
    params,
    literal,
    contact,
    mediaSrc,
    mediaName,
    category,
    expiresAt,
    coupon,
    cardMedia,
    words,
    className,
}: {
    components: unknown;
    /** Values in the campaign format; placeholders are resolved. */
    params?: ParamValues;
    /** Plain values by variable (the template editor's examples). */
    literal?: {
        header?: Record<string, string>;
        body?: Record<string, string>;
        /** Carousel cards' body examples, by card. */
        cards?: Record<string, string>[];
    };
    contact?: SampleContact;
    /** What to show in a media header (link, object URL or example). */
    mediaSrc?: string;
    mediaName?: string;
    /** AUTHENTICATION shows Meta's fixed code message. */
    category?: string;
    /** End of a limited-time offer (Unix ms) for the countdown row. */
    expiresAt?: number;
    /** The code a copy code button copies. */
    coupon?: string;
    /** What to show in each carousel card's header. */
    cardMedia?: (string | undefined)[];
    /** Folded words of a search to highlight (searchWords). */
    words?: string[];
    className?: string;
}) {
    return (
        <div
            className={cn(
                'rounded-xl bg-[#efeae2] p-3 dark:bg-[#0b141a]',
                className,
            )}
            data-testid="template-preview"
        >
            <TemplateMessage
                content={{
                    parsed: parseComponents(components),
                    params,
                    header: literal?.header,
                    body: literal?.body,
                    cards: literal?.cards,
                    contact,
                    mediaSrc,
                    mediaName,
                    category,
                    expiresAt,
                    coupon,
                    cardMedia,
                    words,
                }}
                bubbleClassName="max-w-[20rem] rounded-lg rounded-tl-none bg-white text-[#111b21] shadow-sm dark:bg-[#202c33] dark:text-[#e9edef]"
                chrome={
                    <p className="flex items-center justify-end gap-1 text-[0.6875rem] text-[#667781] dark:text-[#8696a0]">
                        12:34 <CheckCheck className="size-3.5 text-[#53bdeb]" />
                    </p>
                }
            />
        </div>
    );
}

/** Meta's limited-time offer block: heading, countdown and code. */
function OfferRow({
    text,
    hasExpiration,
    ends,
    code,
    words,
}: {
    words?: string[];
    text: string;
    hasExpiration: boolean;
    ends?: number;
    code?: string;
}) {
    const t = useT();
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!hasExpiration || !ends) return;
        const id = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(id);
    }, [hasExpiration, ends]);
    const left = ends ? remaining(ends, now) : undefined;
    const soon = !!ends && ends - now < 3_600_000;
    return (
        <div
            className="mx-1 mt-1 flex items-start gap-2 rounded-md bg-black/5 p-2 dark:bg-white/10"
            data-testid="preview-offer"
        >
            <Gift className="mt-0.5 size-5 shrink-0 text-[#027eb5] dark:text-[#53bdeb]" />
            <div className="min-w-0 flex-1">
                <p className="font-semibold">
                    {text ? (
                        <Highlight text={text} words={words} />
                    ) : (
                        t('templates.preview.offerHeading')
                    )}
                </p>
                {hasExpiration && (
                    <p
                        className={cn(
                            'text-xs text-[#667781] dark:text-[#8696a0]',
                            soon && 'text-red-600 dark:text-red-400',
                        )}
                        data-testid="offer-expiry"
                    >
                        {!left
                            ? t('templates.preview.offerEndsSample')
                            : left.ended
                              ? t('templates.preview.offerEnded')
                              : t('templates.preview.offerEndsIn', {
                                    time: duration(t, left),
                                })}
                    </p>
                )}
                {code && (
                    <p className="font-mono text-xs tracking-wide">{code}</p>
                )}
            </div>
        </div>
    );
}

function duration(
    t: ReturnType<typeof useT>,
    d: { days: number; hours: number; minutes: number },
): string {
    if (d.days > 0)
        return t('templates.preview.daysHours', {
            days: d.days,
            hours: d.hours,
        });
    if (d.hours > 0)
        return t('templates.preview.hoursMinutes', {
            hours: d.hours,
            minutes: d.minutes,
        });
    return t('templates.preview.minutes', { minutes: Math.max(1, d.minutes) });
}

const BUTTON_ROW =
    'flex w-full items-center justify-center gap-1.5 px-2 py-2 text-[0.8125rem] font-medium text-[#027eb5] dark:text-[#53bdeb]';

function PreviewButtons({
    buttons,
    urlValues,
    interactive,
    code,
    words,
}: {
    words?: string[];
    buttons: TemplateButton[];
    urlValues?: Record<number, string>;
    interactive?: boolean;
    /** What a copy code / OTP button copies when no own code is known. */
    code?: string;
}) {
    const t = useT();
    const shown = buttons.length > 3 ? buttons.slice(0, 2) : buttons;
    return (
        <ul className="divide-y divide-black/10 border-t border-black/10 dark:divide-white/10 dark:border-white/10">
            {shown.map((b, i) => (
                <li
                    key={i}
                    data-testid="template-button"
                    data-button-type={b.type}
                >
                    <ButtonRow
                        b={b}
                        url={b.url ? fillUrl(b.url, urlValues?.[i]) : undefined}
                        interactive={interactive}
                        code={b.code ?? code}
                        words={words}
                    />
                </li>
            ))}
            {buttons.length > 3 && (
                <li className={BUTTON_ROW}>
                    <List className="size-3.5" />
                    {t('templates.preview.seeAll')}
                </li>
            )}
        </ul>
    );
}

function ButtonRow({
    b,
    url,
    interactive,
    code,
    words,
}: {
    words?: string[];
    b: TemplateButton;
    url?: string;
    interactive?: boolean;
    code?: string;
}) {
    const t = useT();
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const id = setTimeout(() => setCopied(false), 1500);
        return () => clearTimeout(id);
    }, [copied]);
    const content = (
        <>
            {copied ? (
                <Check className="size-3.5" />
            ) : (
                <ButtonIcon type={b.type} />
            )}
            {copied ? (
                t('inbox.template.copied')
            ) : (
                <span>
                    <Highlight text={buttonLabel(t, b)} words={words} />
                </span>
            )}
        </>
    );
    const copyable =
        (b.type === 'COPY_CODE' ||
            (b.type === 'OTP' &&
                (b.otp_type === 'COPY_CODE' || !b.otp_type))) &&
        !!code;
    if (interactive && b.type === 'URL') {
        const href = safeHref(url);
        if (href)
            return (
                <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                        BUTTON_ROW,
                        'hover:bg-black/5 dark:hover:bg-white/5',
                    )}
                    title={href}
                >
                    {content}
                </a>
            );
    }
    if (interactive && copyable) {
        return (
            <button
                type="button"
                className={cn(
                    BUTTON_ROW,
                    'hover:bg-black/5 dark:hover:bg-white/5',
                )}
                title={code}
                data-testid="template-copy"
                onClick={() => {
                    void navigator.clipboard
                        ?.writeText(code)
                        .then(() => setCopied(true))
                        .catch(() => {});
                }}
            >
                {content}
            </button>
        );
    }
    return (
        <div
            className={BUTTON_ROW}
            title={
                url ?? (b.type === 'PHONE_NUMBER' ? b.phone_number : undefined)
            }
        >
            {content}
        </div>
    );
}

function ButtonIcon({ type }: { type: string }) {
    const cls = 'size-3.5';
    switch (type) {
        case 'URL':
            return <ExternalLink className={cls} />;
        case 'PHONE_NUMBER':
            return <Phone className={cls} />;
        case 'VOICE_CALL':
            return <PhoneCall className={cls} />;
        case 'COPY_CODE':
        case 'OTP':
            return <Copy className={cls} />;
        case 'FLOW':
            return <ListChecks className={cls} />;
        default:
            return <Reply className={cls} />;
    }
}

function buttonLabel(t: ReturnType<typeof useT>, b: TemplateButton): string {
    if (b.text) return b.text;
    switch (b.type) {
        case 'COPY_CODE':
            return t('templates.preview.copyCode');
        case 'OTP':
            return b.otp_type === 'COPY_CODE' || !b.otp_type
                ? t('templates.preview.copyCode')
                : b.autofill_text || t('templates.preview.autofill');
        case 'VOICE_CALL':
            return t('templates.preview.callNow');
    }
    return b.type.toLowerCase();
}

function fillUrl(url: string, value: string | undefined): string {
    return value ? url.replace(VARIABLE, value) : url;
}

function MediaPlaceholder({
    icon,
    text,
}: {
    icon: ReactNode;
    text: ReactNode;
}) {
    return (
        <div className="m-1 mb-0 flex aspect-[1.91/1] flex-col items-center justify-center gap-1 rounded-md bg-black/5 text-xs text-[#667781] dark:bg-white/10 [&>svg]:size-7">
            {icon}
            {text}
        </div>
    );
}

function DocumentHeader({ src, name }: { src?: string; name: string }) {
    const inner = (
        <>
            <FileText className="size-7 shrink-0 text-red-500" />
            <span className="truncate text-xs">{name}</span>
        </>
    );
    const cls =
        'm-1 mb-0 flex items-center gap-2 rounded-md bg-black/5 p-2.5 dark:bg-white/10';
    return src ? (
        <a href={src} download={name} className={cn(cls, 'hover:underline')}>
            {inner}
        </a>
    ) : (
        <div className={cls}>{inner}</div>
    );
}

/**
 * The header image. Links to other sites are not loaded by the panel (its
 * content security policy), so they show as a labelled placeholder.
 */
function ImageHeader({ src, label }: { src?: string; label: string }) {
    const [failed, setFailed] = useState<string | null>(null);
    if (!src || failed === src) {
        return (
            <MediaPlaceholder
                icon={<ImageIcon />}
                text={
                    src && /^https?:/i.test(src) ? (
                        <span className="max-w-full truncate px-3">{src}</span>
                    ) : (
                        label
                    )
                }
            />
        );
    }
    return (
        // eslint-disable-next-line @next/next/no-img-element -- user-provided preview, any origin
        <img
            src={src}
            alt=""
            // An error before hydration fires no onError: catch it here.
            ref={(img) => {
                if (img?.complete && img.naturalWidth === 0) setFailed(src);
            }}
            onError={() => setFailed(src)}
            className="m-1 mb-0 aspect-[1.91/1] w-[calc(100%-0.5rem)] rounded-md object-cover"
        />
    );
}
