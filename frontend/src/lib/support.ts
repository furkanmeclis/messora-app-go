/**
 * Support tickets and feedback (Phase 18 P8, docs/SUPPORT.md): helpers
 * shared by the workspace panel and the platform admin panel. Pure
 * functions; the unit tests run them under node --test.
 */

export type SupportStatus = 'open' | 'pending' | 'resolved' | 'closed';
export type SupportPriority = 'low' | 'normal' | 'high';

export const STATUSES: SupportStatus[] = [
    'open',
    'pending',
    'resolved',
    'closed',
];
export const PRIORITIES: SupportPriority[] = ['low', 'normal', 'high'];

/** Badge variant of a ticket status. */
export function statusVariant(
    s: string,
): 'default' | 'secondary' | 'outline' | 'destructive' {
    switch (s) {
        case 'open':
            return 'default';
        case 'pending':
            return 'secondary';
        case 'resolved':
            return 'outline';
        default:
            return 'outline';
    }
}

/** The emoji scale of the feedback widget and the satisfaction rating. */
export const RATING_EMOJI = ['😞', '🙁', '😐', '🙂', '😍'] as const;

/** A file size for people: 512 B, 12 KB, 3.4 MB. */
export function formatBytes(n: number, locale = 'tr'): string {
    const fmt = (v: number, d: number) =>
        v.toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US', {
            maximumFractionDigits: d,
        });
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${fmt(n / 1024, 0)} KB`;
    return `${fmt(n / 1024 / 1024, 1)} MB`;
}

/** Whether a file's type is in the allowed list (`image/*` covers images). */
export function allowedType(type: string, allowed: string[]): boolean {
    const t = type.toLowerCase();
    if (!t || t === 'image/svg+xml' || t === 'text/html') return false;
    return allowed.some(
        (a) => a === t || (a.endsWith('/*') && t.startsWith(a.slice(0, -1))),
    );
}

/** The browser and operating system of a user agent (as the server sees them). */
export function browserOS(ua: string): { browser: string; os: string } {
    const ver = (token: string) => {
        const i = ua.indexOf(token);
        if (i < 0) return '';
        const m = /^[^ ;).]+/.exec(ua.slice(i + token.length));
        return m ? m[0] : '';
    };
    let browser = '';
    for (const [token, name] of [
        ['Edg/', 'Edge'],
        ['OPR/', 'Opera'],
        ['SamsungBrowser/', 'Samsung Internet'],
        ['Firefox/', 'Firefox'],
        ['FxiOS/', 'Firefox'],
        ['CriOS/', 'Chrome'],
        ['Chrome/', 'Chrome'],
    ] as const) {
        const v = ver(token);
        if (v) {
            browser = `${name} ${v}`;
            break;
        }
    }
    if (!browser && ua.includes('Safari/')) {
        browser = `Safari ${ver('Version/')}`.trim();
    }
    let os = '';
    if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
    else if (ua.includes('Android')) os = 'Android';
    else if (ua.includes('Windows')) os = 'Windows';
    else if (ua.includes('Mac OS X') || ua.includes('Macintosh')) os = 'macOS';
    else if (ua.includes('CrOS')) os = 'ChromeOS';
    else if (ua.includes('Linux')) os = 'Linux';
    return { browser, os };
}

/** The page context the panel sends with a ticket or feedback. */
export type ClientContext = {
    page_url?: string;
    locale?: string;
    timezone?: string;
    screen?: string;
    viewport?: string;
};

/** Reads the context from the browser (call in an event handler). */
export function readClientContext(
    w: {
        location: { href: string };
        navigator: { language: string };
        screen: { width: number; height: number };
        innerWidth: number;
        innerHeight: number;
    },
    page?: string,
): ClientContext {
    let timezone = '';
    try {
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
        // unknown
    }
    return {
        page_url: (page ?? w.location.href).slice(0, 2000),
        locale: w.navigator.language.slice(0, 20),
        timezone: timezone.slice(0, 64),
        screen: `${w.screen.width}x${w.screen.height}`,
        viewport: `${w.innerWidth}x${w.innerHeight}`,
    };
}

/**
 * The page a ticket is about: the page the person came from (`?from=`,
 * same origin only), else the current one.
 */
export function referringPage(from: string | null, origin: string): string {
    if (!from) return '';
    try {
        const u = new URL(from, origin);
        return u.origin === origin ? u.href : '';
    } catch {
        return '';
    }
}

// ── Markdown (a safe subset) ───────────────────────────────────────────────

export type Inline =
    | { t: 'text'; v: string }
    | { t: 'strong'; c: Inline[] }
    | { t: 'em'; c: Inline[] }
    | { t: 'code'; v: string }
    | { t: 'link'; href: string; c: Inline[] }
    | { t: 'br' };

export type Block =
    | { t: 'p'; c: Inline[] }
    | { t: 'h'; level: 1 | 2 | 3; c: Inline[] }
    | { t: 'ul' | 'ol'; items: Inline[][] }
    | { t: 'quote'; c: Inline[] }
    | { t: 'pre'; v: string };

/** Only http(s) and mailto links; anything else stays text. */
export function safeHref(href: string): string | null {
    const h = href.trim();
    if (/^https?:\/\//i.test(h) || /^mailto:/i.test(h)) return h;
    return null;
}

/** Parses the inline part of Markdown: **bold**, *italic*, `code`, [links](https://…). */
export function parseInline(s: string): Inline[] {
    const out: Inline[] = [];
    let text = '';
    const flush = () => {
        if (text) out.push({ t: 'text', v: text });
        text = '';
    };
    let i = 0;
    while (i < s.length) {
        const rest = s.slice(i);
        let m: RegExpExecArray | null;
        if ((m = /^`([^`]+)`/.exec(rest))) {
            flush();
            out.push({ t: 'code', v: m[1]! });
        } else if (
            (m = /^\*\*([^*]+)\*\*/.exec(rest)) ||
            (m = /^__([^_]+)__/.exec(rest))
        ) {
            flush();
            out.push({ t: 'strong', c: parseInline(m[1]!) });
        } else if (
            (m = /^\*([^*\s][^*]*)\*/.exec(rest)) ||
            (m = /^_([^_\s][^_]*)_/.exec(rest))
        ) {
            flush();
            out.push({ t: 'em', c: parseInline(m[1]!) });
        } else if ((m = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest))) {
            const href = safeHref(m[2]!);
            if (href) {
                flush();
                out.push({ t: 'link', href, c: parseInline(m[1]!) });
            } else {
                text += m[1]!;
            }
        } else if ((m = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/.exec(rest))) {
            flush();
            out.push({ t: 'link', href: m[0], c: [{ t: 'text', v: m[0] }] });
        } else if (rest[0] === '\n') {
            flush();
            out.push({ t: 'br' });
            m = { 0: '\n' } as unknown as RegExpExecArray;
        } else {
            text += rest[0]!;
            i++;
            continue;
        }
        i += m[0].length;
    }
    flush();
    return out;
}

/** Parses a safe subset of Markdown into blocks (rendered as React, never as HTML). */
export function parseMarkdown(src: string): Block[] {
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    const blocks: Block[] = [];
    let para: string[] = [];
    const endPara = () => {
        if (para.length)
            blocks.push({ t: 'p', c: parseInline(para.join('\n')) });
        para = [];
    };
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        if (line.startsWith('```')) {
            endPara();
            const code: string[] = [];
            i++;
            while (i < lines.length && !lines[i]!.startsWith('```'))
                code.push(lines[i++]!);
            blocks.push({ t: 'pre', v: code.join('\n') });
            continue;
        }
        const h = /^(#{1,3})\s+(.*)$/.exec(line);
        if (h) {
            endPara();
            blocks.push({
                t: 'h',
                level: h[1]!.length as 1 | 2 | 3,
                c: parseInline(h[2]!),
            });
            continue;
        }
        const ul = /^\s*[-*]\s+(.*)$/.exec(line);
        const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
        if (ul || ol) {
            endPara();
            const kind = ul ? 'ul' : 'ol';
            const items: Inline[][] = [];
            while (i < lines.length) {
                const m =
                    kind === 'ul'
                        ? /^\s*[-*]\s+(.*)$/.exec(lines[i]!)
                        : /^\s*\d+[.)]\s+(.*)$/.exec(lines[i]!);
                if (!m) break;
                items.push(parseInline(m[1]!));
                i++;
            }
            i--;
            blocks.push({ t: kind, items });
            continue;
        }
        if (line.startsWith('>')) {
            endPara();
            const q: string[] = [];
            while (i < lines.length && lines[i]!.startsWith('>'))
                q.push(lines[i++]!.replace(/^>\s?/, ''));
            i--;
            blocks.push({ t: 'quote', c: parseInline(q.join('\n')) });
            continue;
        }
        if (line.trim() === '') {
            endPara();
            continue;
        }
        para.push(line);
    }
    endPara();
    return blocks;
}
