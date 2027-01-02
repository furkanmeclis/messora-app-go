import {
    CalendarClock,
    CircleCheck,
    Hourglass,
    PencilLine,
    type LucideIcon,
} from 'lucide-react-native';

import type { Schemas } from '@/api/client';

export type Offer = Schemas['Offer'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The offer form, as the panel's (apps/web/…/templates/offers/actions.ts). */
export type OfferForm = {
    title: string;
    description: string;
    discount_text: string;
    product: string;
    starts_at: string;
    ends_at: string;
    image_url: string;
    /** A media library image ('' for none). */
    image_asset_id: string;
    cta_url: string;
    coupon_code: string;
    template_id: string;
    /** Scheduled (active between start and end) instead of a draft. */
    publish: boolean;
};

/** A new offer: from now for a week, published. */
export function emptyForm(now = new Date()): OfferForm {
    const start = new Date(now);
    start.setSeconds(0, 0);
    const end = new Date(start.getTime() + 7 * 86_400_000);
    return {
        title: '',
        description: '',
        discount_text: '',
        product: '',
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        image_url: '',
        image_asset_id: '',
        cta_url: '',
        coupon_code: '',
        template_id: '',
        publish: true,
    };
}

export function formOf(o: Offer): OfferForm {
    return {
        title: o.title,
        description: o.description,
        discount_text: o.discount_text,
        product: o.product,
        starts_at: o.starts_at,
        ends_at: o.ends_at,
        image_url: o.image_url ?? '',
        image_asset_id: o.image_asset_id ?? '',
        cta_url: o.cta_url ?? '',
        coupon_code: o.coupon_code ?? '',
        template_id: o.template_id ?? '',
        publish: o.status !== 'draft',
    };
}

/** POST /offers: empty optional fields are left out. */
export function createBody(f: OfferForm): Schemas['OfferInput'] {
    return {
        title: f.title.trim(),
        description: f.description,
        discount_text: f.discount_text,
        product: f.product,
        starts_at: f.starts_at,
        ends_at: f.ends_at,
        status: f.publish ? 'scheduled' : 'draft',
        ...(f.image_url.trim() ? { image_url: f.image_url.trim() } : {}),
        ...(UUID.test(f.image_asset_id)
            ? { image_asset_id: f.image_asset_id }
            : {}),
        ...(f.cta_url.trim() ? { cta_url: f.cta_url.trim() } : {}),
        ...(f.coupon_code.trim() ? { coupon_code: f.coupon_code.trim() } : {}),
        ...(UUID.test(f.template_id) ? { template_id: f.template_id } : {}),
    };
}

/** PATCH /offers/{id}: empty strings clear; no template unlinks it. */
export function updateBody(f: OfferForm): Schemas['OfferUpdate'] {
    return {
        title: f.title.trim(),
        description: f.description,
        discount_text: f.discount_text,
        product: f.product,
        starts_at: f.starts_at,
        ends_at: f.ends_at,
        image_url: f.image_url.trim(),
        image_asset_id: UUID.test(f.image_asset_id) ? f.image_asset_id : '',
        cta_url: f.cta_url.trim(),
        coupon_code: f.coupon_code.trim(),
        status: f.publish ? 'scheduled' : 'draft',
        ...(UUID.test(f.template_id)
            ? { template_id: f.template_id }
            : { clear_template: true }),
    };
}

export type FormProblem = 'title' | 'ends';

/** What keeps the form from being saved (the API checks the rest). */
export function formProblems(f: OfferForm): FormProblem[] {
    const out: FormProblem[] = [];
    if (!f.title.trim()) out.push('title');
    if (Date.parse(f.ends_at) <= Date.parse(f.starts_at)) out.push('ends');
    return out;
}

/** The status badge's tone. */
export const STATUS_ICON: Record<Offer['status'], LucideIcon> = {
    active: CircleCheck,
    scheduled: CalendarClock,
    draft: PencilLine,
    expired: Hourglass,
};

export function statusTone(
    s: Offer['status'],
): 'success' | 'primary' | 'neutral' | 'warning' {
    switch (s) {
        case 'active':
            return 'success';
        case 'scheduled':
            return 'primary';
        case 'expired':
            return 'warning';
        default:
            return 'neutral';
    }
}
