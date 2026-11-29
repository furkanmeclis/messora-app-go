import {
    createBody,
    emptyForm,
    formOf,
    formProblems,
    shiftIso,
    updateBody,
    type Offer,
} from '@/features/offers/form';
import { planOfferSend } from '@/features/offers/send-sheet';

const ASSET = '019a8c2e-4f1b-7a31-9c3d-5e7a10000031';
const TPL = '019a8c2e-4f1b-7a14-9c3d-5e7a10000014';

const offer: Offer = {
    id: '019a8c2e-4f1b-7a13-9c3d-5e7a10000013',
    title: 'Winter sale',
    description: 'All coats',
    discount_text: '25% off',
    product: 'Coats',
    starts_at: '2026-11-25T00:00:00.000Z',
    ends_at: '2026-11-30T21:00:00.000Z',
    status: 'active',
    image_asset_id: ASSET,
    image_url: null,
    image_media_id: null,
    cta_url: 'https://shop.example.com',
    coupon_code: 'WINTER25',
    template_id: TPL,
    created_at: '2026-11-20T10:00:00Z',
    updated_at: '2026-11-20T10:00:00Z',
};

test('a new offer runs a week from now and is published', () => {
    const f = emptyForm(new Date('2026-11-29T10:15:30.000Z'));
    expect(f.starts_at).toBe('2026-11-29T10:15:00.000Z');
    expect(f.ends_at).toBe('2026-12-06T10:15:00.000Z');
    expect(f.publish).toBe(true);
    expect(formProblems(f)).toEqual(['title']);
});

test('create leaves empty optional fields out', () => {
    const f = { ...emptyForm(), title: '  Sale ', publish: false };
    const body = createBody(f);
    expect(body.title).toBe('Sale');
    expect(body.status).toBe('draft');
    expect(body).not.toHaveProperty('image_asset_id');
    expect(body).not.toHaveProperty('template_id');
    expect(body).not.toHaveProperty('coupon_code');
    const full = createBody(formOf(offer));
    expect(full).toMatchObject({
        status: 'scheduled',
        image_asset_id: ASSET,
        template_id: TPL,
        coupon_code: 'WINTER25',
        cta_url: 'https://shop.example.com',
    });
});

test('update clears with empty strings and unlinks the template', () => {
    const f = { ...formOf(offer), image_asset_id: '', template_id: '' };
    const body = updateBody(f);
    expect(body.image_asset_id).toBe('');
    expect(body.clear_template).toBe(true);
    expect(body).not.toHaveProperty('template_id');
    expect(updateBody(formOf(offer))).toMatchObject({
        template_id: TPL,
        image_asset_id: ASSET,
    });
});

test('the end must come after the start', () => {
    const f = { ...formOf(offer), ends_at: offer.starts_at };
    expect(formProblems(f)).toEqual(['ends']);
    expect(shiftIso('2026-11-29T10:00:00.000Z', 90)).toBe(
        '2026-11-29T11:30:00.000Z',
    );
});

test('sending: a message inside the window, else the template', () => {
    const inside = planOfferSend(offer, true);
    expect(inside.kind).toBe('message');
    if (inside.kind === 'message')
        expect(inside.body).toMatchObject({
            type: 'image',
            media: { asset_id: ASSET },
        });
    expect(planOfferSend(offer, false)).toEqual({
        kind: 'template',
        templateId: TPL,
    });
    expect(planOfferSend({ ...offer, template_id: null }, false)).toEqual({
        kind: 'no-template',
    });
});
