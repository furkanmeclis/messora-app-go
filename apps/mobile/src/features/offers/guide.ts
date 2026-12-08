import type { Schemas } from '@/api/client';
import { variablesOf } from '@/features/inbox/templates';
import { shapeOf } from '@/features/templates/params';

import type { Offer } from './form';

type Template = Schemas['Template'];

/**
 * The guided "New offer" screen, as the panel's offer screen
 * (apps/web/…/templates/offers/new/guide.ts): one form makes the offer and,
 * unless an approved limited-time offer template is reused, its template
 * (POST /offers with template; the server builds the components).
 */

/** Meta's limits for limited-time offer templates. */
export const GUIDE_LIMITS = {
    title: 16,
    coupon: 15,
    body: 600,
    button: 25,
} as const;

export type GuideForm = {
    mode: 'new' | 'reuse';
    title: string;
    starts_at: string;
    ends_at: string;
    coupon_code: string;
    cta_url: string;
    button_text: string;
    body: string;
    body_examples: string[];
    /** A library image: the offer's image and the template's header. */
    image_asset_id: string;
    template_id: string;
    account_id: string;
    /** '' = made from the title. */
    name: string;
    language: string;
    discount_text: string;
    publish: boolean;
};

/** A week ahead, at the end of that day. */
export function defaultEnd(now: Date): Date {
    const end = new Date(now.getTime() + 7 * 86_400_000);
    end.setHours(23, 59, 0, 0);
    return end;
}

export function emptyGuide(
    now: Date,
    d: {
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
        button_text: d.button_text,
        body: d.body,
        body_examples: [],
        image_asset_id: '',
        template_id: '',
        account_id: d.account_id,
        name: '',
        language: d.language,
        discount_text: '',
        publish: true,
    };
}

/** Coupon codes of the latest offers, newest first, without repeats. */
export function recentCoupons(offers: Offer[], limit = 4): string[] {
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

/** Approved limited-time offer templates, newest first. */
/**
 * The WhatsApp account a new offer's template goes to unless one is
 * chosen: the account of the newest template when it is still connected,
 * otherwise the first one (as in the panel).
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

export function reusableTemplates(templates: Template[]): Template[] {
    return templates
        .filter((x) => x.status === 'APPROVED' && shapeOf(x).lto)
        .sort((a, b) => (b.synced_at ?? '').localeCompare(a.synced_at ?? ''));
}

/** The template the server will submit, for the live preview. */
export function previewTemplate(f: GuideForm): Template {
    const components: Record<string, unknown>[] = [];
    if (f.image_asset_id) components.push({ type: 'HEADER', format: 'IMAGE' });
    components.push({
        type: 'LIMITED_TIME_OFFER',
        limited_time_offer: {
            text: f.title.trim() || '…',
            has_expiration: true,
        },
    });
    components.push({ type: 'BODY', text: f.body.trim() || '…' });
    const buttons: Record<string, unknown>[] = [];
    if (f.coupon_code.trim())
        buttons.push({ type: 'COPY_CODE', example: f.coupon_code.trim() });
    buttons.push({
        type: 'URL',
        text: f.button_text.trim() || '…',
        url: f.cta_url.trim() || 'https://',
    });
    components.push({ type: 'BUTTONS', buttons });
    return {
        id: 'preview',
        account_id: f.account_id,
        name: f.name || 'offer',
        language: f.language,
        category: 'MARKETING',
        status: 'PENDING',
        parameter_format: 'POSITIONAL',
        components,
        rejected_reason: '',
    };
}

export type GuideProblem =
    | 'title'
    | 'titleLong'
    | 'ends'
    | 'couponLong'
    | 'url'
    | 'body'
    | 'bodyLong'
    | 'example'
    | 'button'
    | 'template'
    | 'account';

const isURL = (s: string) => /^https?:\/\/[^\s/]+\.[^\s]+/i.test(s.trim());

/** What keeps the form from being sent, by field (the API checks again). */
export function guideProblems(
    f: GuideForm,
    now: Date,
    accounts: number,
): Partial<Record<string, GuideProblem>> {
    const e: Partial<Record<string, GuideProblem>> = {};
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
    if (variablesOf(f.body).some((_, i) => !f.body_examples[i]?.trim()))
        e.body_examples = 'example';
    if (!f.button_text.trim() || len(f.button_text) > GUIDE_LIMITS.button)
        e.button_text = 'button';
    if (accounts > 1 && !f.account_id) e.account_id = 'account';
    return e;
}

/** POST /offers for the form. */
export function guideBody(f: GuideForm): Schemas['OfferInput'] {
    const opt = (k: string, v: string) => (v.trim() ? { [k]: v.trim() } : {});
    const body: Schemas['OfferInput'] = {
        title: f.title.trim(),
        discount_text: f.discount_text,
        starts_at: f.starts_at,
        ends_at: f.ends_at,
        status: f.publish ? 'scheduled' : 'draft',
        ...opt('coupon_code', f.coupon_code),
        ...opt('cta_url', f.cta_url),
        ...opt('image_asset_id', f.image_asset_id),
    };
    if (f.mode === 'reuse') return { ...body, template_id: f.template_id };
    const vars = variablesOf(f.body);
    return {
        ...body,
        template: {
            language: f.language,
            body: f.body.trim(),
            button_text: f.button_text.trim(),
            header: f.image_asset_id ? 'image' : 'none',
            ...(vars.length
                ? {
                      body_examples: vars.map(
                          (_, i) => f.body_examples[i]?.trim() ?? '',
                      ),
                  }
                : {}),
            ...opt('name', f.name),
            ...opt('account_id', f.account_id),
        },
    };
}

/** Where the API's field names show on the form. */
export function fieldOfServer(key: string): string {
    if (key.startsWith('template.')) return key.slice('template.'.length);
    if (key === 'image_asset_id') return 'image';
    return key;
}

export type Approval = 'approved' | 'pending' | 'rejected' | 'paused' | 'none';

/** The linked template's Meta review. */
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
