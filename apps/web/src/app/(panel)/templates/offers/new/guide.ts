import type { Offer, Schemas, Template } from '../../../../../lib/types';
import { shapeOf, variablesOf } from '../../../../../lib/templates.ts';
import { variableEdge } from '../../new/draft.ts';

/**
 * The offer screen (/templates/offers/new): one guided form makes the
 * offer and, unless an approved limited-time offer template is reused, its
 * template (POST /offers with template; the server builds the components
 * the same way, see apps/backend/internal/modules/offers/template.go).
 */

/** Meta's limits for limited-time offer templates. */
export const GUIDE_LIMITS = {
    title: 16,
    coupon: 15,
    body: 600,
    button: 25,
    header: 60,
} as const;

export type GuideMode = 'new' | 'reuse';

export type GuideForm = {
    mode: GuideMode;
    /** The offer's title, WhatsApp's offer text above the countdown. */
    title: string;
    starts_at: string;
    ends_at: string;
    coupon_code: string;
    cta_url: string;
    button_text: string;
    body: string;
    /** Examples of {{1}}, {{2}}… in order. */
    body_examples: string[];
    header: 'none' | 'image' | 'text';
    header_text: string;
    /** A media library image: the offer's image and the template's header. */
    image_asset_id: string;
    /** The reused template (mode reuse). */
    template_id: string;
    /** The departments the new template is opened to (Departments mode). */
    department_ids: string[];
    // Advanced.
    account_id: string;
    /** '' = made from the title. */
    name: string;
    language: string;
    discount_text: string;
    product: string;
    description: string;
    publish: boolean;
};

/** The default end: a week ahead, at the end of that day. */
export function defaultEnd(now: Date): Date {
    const end = new Date(now.getTime() + 7 * 86_400_000);
    end.setHours(23, 59, 0, 0);
    return end;
}

/** Quick end choices: today at 23:59, in 3 days, a week, two weeks. */
export type EndPreset = 'tonight' | 'days3' | 'week' | 'weeks2';

export function endPresets(now: Date): { key: EndPreset; at: Date }[] {
    const day = (n: number) => {
        const d = new Date(now.getTime() + n * 86_400_000);
        d.setHours(23, 59, 0, 0);
        return d;
    };
    const today = day(0);
    return [
        ...(today.getTime() - now.getTime() > 3_600_000
            ? [{ key: 'tonight' as const, at: today }]
            : []),
        { key: 'days3' as const, at: day(3) },
        { key: 'week' as const, at: day(7) },
        { key: 'weeks2' as const, at: day(14) },
    ];
}

export function emptyGuide(
    now: Date,
    defaults: {
        language: string;
        account_id: string;
        body: string;
        button_text: string;
    },
): GuideForm {
    return {
        mode: 'new',
        title: '',
        starts_at: now.toISOString(),
        ends_at: defaultEnd(now).toISOString(),
        coupon_code: '',
        cta_url: '',
        button_text: defaults.button_text,
        body: defaults.body,
        body_examples: [],
        header: 'none',
        header_text: '',
        image_asset_id: '',
        template_id: '',
        department_ids: [],
        account_id: defaults.account_id,
        name: '',
        language: defaults.language,
        discount_text: '',
        product: '',
        description: '',
        publish: true,
    };
}

/** Coupon codes of the latest offers, newest first, without repeats. */
export function recentCoupons(offers: Offer[], limit = 5): string[] {
    const out: string[] = [];
    for (const o of [...offers].sort((a, b) =>
        b.created_at.localeCompare(a.created_at),
    )) {
        const c = o.coupon_code?.trim();
        if (c && !out.includes(c)) out.push(c);
        if (out.length === limit) break;
    }
    return out;
}

const FOLD: Record<string, string> = {
    ç: 'c',
    ğ: 'g',
    ı: 'i',
    ö: 'o',
    ş: 's',
    ü: 'u',
    ß: 'ss',
};

/** As the server's TemplateName: offer_<title>_<MMDD>_<HHMM> (UTC). */
export function suggestedName(title: string, at: Date): string {
    let s = title
        .replaceAll('İ', 'i')
        .toLowerCase()
        .replace(/[çğıöşüß]/g, (c) => FOLD[c] ?? c)
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    if (s.length > 40) s = s.slice(0, 40).replace(/_+$/, '');
    const p = (n: number) => String(n).padStart(2, '0');
    const stamp = `${p(at.getUTCMonth() + 1)}${p(at.getUTCDate())}_${p(at.getUTCHours())}${p(at.getUTCMinutes())}`;
    return `offer_${s || 'deal'}_${stamp}`;
}

/** Approved limited-time offer templates, newest first. */
export function reusableTemplates(templates: Template[]): Template[] {
    return templates
        .filter((x) => x.status === 'APPROVED' && shapeOf(x).lto)
        .sort((a, b) => (b.synced_at ?? '').localeCompare(a.synced_at ?? ''));
}

/**
 * The WhatsApp account a new offer's template goes to unless one is
 * chosen: the account of the newest template when it is still connected,
 * otherwise the first one; none without accounts.
 */
export function defaultAccount(
    accounts: { id: string }[],
    templates: Template[],
): string {
    const ids = new Set(accounts.map((a) => a.id));
    const newest = [...templates]
        .filter((x) => ids.has(x.account_id))
        .sort((a, b) =>
            (b.synced_at ?? '').localeCompare(a.synced_at ?? ''),
        )[0];
    return newest?.account_id ?? accounts[0]?.id ?? '';
}

/** The fields under "Advanced options"; an error there opens it. */
export const ADVANCED_FIELDS = [
    'account_id',
    'name',
    'language',
    'header_text',
    'starts_at',
] as const;

export const hasAdvancedError = (errors: Record<string, unknown>) =>
    ADVANCED_FIELDS.some((k) => k in errors);

/** The components the server will submit (for the live preview). */
export function previewComponents(f: GuideForm): Record<string, unknown>[] {
    const out: Record<string, unknown>[] = [];
    if (f.header === 'text' && f.header_text.trim())
        out.push({
            type: 'HEADER',
            format: 'TEXT',
            text: f.header_text.trim(),
        });
    if (f.header === 'image') out.push({ type: 'HEADER', format: 'IMAGE' });
    out.push({
        type: 'LIMITED_TIME_OFFER',
        limited_time_offer: {
            text: f.title.trim() || '…',
            has_expiration: true,
        },
    });
    out.push({ type: 'BODY', text: f.body.trim() || '…' });
    const buttons: Record<string, unknown>[] = [];
    if (f.coupon_code.trim())
        buttons.push({ type: 'COPY_CODE', example: f.coupon_code.trim() });
    buttons.push({
        type: 'URL',
        text: f.button_text.trim() || '…',
        url: webAddress(f.cta_url) || 'https://',
    });
    out.push({ type: 'BUTTONS', buttons });
    return out;
}

/** The body's variables ("1", "2"…). */
export function bodyVariables(body: string): string[] {
    return variablesOf(body);
}

/** What a field is missing, as an i18n key under offers.guide.problems. */
export type Problem =
    | 'title'
    | 'titleLong'
    | 'ends'
    | 'couponLong'
    | 'url'
    | 'body'
    | 'bodyLong'
    | 'bodyEdges'
    | 'example'
    | 'button'
    | 'image'
    | 'headerText'
    | 'template'
    | 'account';

/** "www.shop.com" as people type it becomes a full https address. */
export function webAddress(s: string): string {
    const v = s.trim();
    return /^www\.[^\s/]+\.[^\s]/i.test(v) ? `https://${v}` : v;
}

const isURL = (s: string) => /^https?:\/\/[^\s/]+\.[^\s]+/i.test(webAddress(s));

/** The form's problems by field id (the server checks again). */
export function guideProblems(
    f: GuideForm,
    now: Date,
    accounts: number,
): Record<string, Problem> {
    const e: Record<string, Problem> = {};
    const len = (s: string) => [...s.trim()].length;
    if (!f.title.trim()) e.title = 'title';
    else if (f.mode === 'new' && len(f.title) > GUIDE_LIMITS.title)
        e.title = 'titleLong';
    const ends = Date.parse(f.ends_at);
    if (
        !Number.isFinite(ends) ||
        ends <= now.getTime() ||
        ends <= Date.parse(f.starts_at)
    )
        e.ends_at = 'ends';
    if (len(f.coupon_code) > GUIDE_LIMITS.coupon) e.coupon_code = 'couponLong';
    if (f.mode === 'reuse') {
        if (!f.template_id) e.template_id = 'template';
        if (f.cta_url.trim() && !isURL(f.cta_url)) e.cta_url = 'url';
        return e;
    }
    if (!isURL(f.cta_url)) e.cta_url = 'url';
    if (!f.body.trim()) e.body = 'body';
    else if (len(f.body) > GUIDE_LIMITS.body) e.body = 'bodyLong';
    else if (variableEdge(f.body)) e.body = 'bodyEdges';
    bodyVariables(f.body).forEach((_, i) => {
        if (!f.body_examples[i]?.trim()) e[`example-${i}`] = 'example';
    });
    if (!f.button_text.trim() || len(f.button_text) > GUIDE_LIMITS.button)
        e.button_text = 'button';
    if (f.header === 'image' && !f.image_asset_id) e.image = 'image';
    if (
        f.header === 'text' &&
        (!f.header_text.trim() || len(f.header_text) > GUIDE_LIMITS.header)
    )
        e.header_text = 'headerText';
    if (accounts > 1 && !f.account_id) e.account_id = 'account';
    return e;
}

/** POST /offers for the form. */
export function guideBody(f: GuideForm): Schemas['OfferInput'] {
    const opt = (k: string, v: string) => (v.trim() ? { [k]: v.trim() } : {});
    const body: Schemas['OfferInput'] = {
        title: f.title.trim(),
        description: f.description,
        discount_text: f.discount_text,
        product: f.product,
        starts_at: f.starts_at,
        ends_at: f.ends_at,
        status: f.publish ? 'scheduled' : 'draft',
        ...opt('coupon_code', f.coupon_code),
        ...opt('cta_url', webAddress(f.cta_url)),
        ...opt('image_asset_id', f.image_asset_id),
    };
    if (f.mode === 'reuse') return { ...body, template_id: f.template_id };
    const vars = bodyVariables(f.body);
    return {
        ...body,
        template: {
            language: f.language,
            body: f.body.trim(),
            button_text: f.button_text.trim(),
            header: f.header,
            ...(f.header === 'text'
                ? { header_text: f.header_text.trim() }
                : {}),
            ...(vars.length
                ? {
                      body_examples: vars.map(
                          (_, i) => f.body_examples[i]?.trim() ?? '',
                      ),
                  }
                : {}),
            ...opt('name', f.name),
            ...opt('account_id', f.account_id),
            ...(f.department_ids.length
                ? { department_ids: f.department_ids }
                : {}),
        },
    };
}

/** Where the server's field names show on the form. */
export function fieldOfServer(key: string): string {
    if (key === 'template.body_examples') return 'example-0';
    if (key.startsWith('template.')) return key.slice('template.'.length);
    if (key === 'image_asset_id') return 'image';
    return key;
}

/** The linked template's review, for the status shown after saving. */
export type Approval = 'approved' | 'pending' | 'rejected' | 'paused' | 'none';

export function approvalOf(t: Pick<Template, 'status'> | undefined): Approval {
    switch (t?.status) {
        case 'APPROVED':
            return 'approved';
        case 'PENDING':
        case 'IN_APPEAL':
            return 'pending';
        case 'REJECTED':
        case 'DISABLED':
            return 'rejected';
        case 'PAUSED':
            return 'paused';
    }
    return 'none';
}
