import {
    createBody,
    offerFills,
    wizardProblems,
} from '@/features/campaigns/model';
import { emptyValues } from '@/features/templates/params';
import {
    approvalOf,
    defaultAccount,
    defaultEnd,
    emptyGuide,
    fieldOfServer,
    guideBody,
    guideProblems,
    previewTemplate,
    recentCoupons,
    reusableTemplates,
    type GuideForm,
} from '@/features/offers/guide';
import type { Offer } from '@/features/offers/form';

const NOW = new Date(2026, 11, 8, 15, 30);

function form(patch: Partial<GuideForm> = {}): GuideForm {
    return {
        ...emptyGuide(NOW, {
            language: 'tr',
            account_id: '',
            body: 'Use the code below at checkout.',
            button_text: 'Visit website',
        }),
        title: 'Winter sale',
        coupon_code: 'WINTER25',
        cta_url: 'https://shop.test/winter',
        ...patch,
    };
}

const LTO = [
    { type: 'LIMITED_TIME_OFFER', limited_time_offer: { text: 'x' } },
    { type: 'BODY', text: 'Hi' },
    {
        type: 'BUTTONS',
        buttons: [
            { type: 'COPY_CODE', example: 'X' },
            { type: 'URL', text: 'Shop', url: 'https://shop.test' },
        ],
    },
];

test('defaults: a week ahead at the end of the day, published', () => {
    const end = defaultEnd(NOW);
    expect([end.getDate(), end.getHours(), end.getMinutes()]).toEqual([
        15, 23, 59,
    ]);
    expect(form().publish).toBe(true);
});

test('recent coupons are the newest unique codes', () => {
    const o = (code: string | null, at: string) =>
        ({ coupon_code: code, created_at: at }) as Offer;
    expect(
        recentCoupons([
            o('OLD', '2026-01-01T00:00:00Z'),
            o('NEW', '2026-02-01T00:00:00Z'),
            o('OLD', '2026-01-02T00:00:00Z'),
        ]),
    ).toEqual(['NEW', 'OLD']);
});

test('the preview reuses the coupon and the link as buttons', () => {
    const t = previewTemplate(form({ image_asset_id: 'a' }));
    expect(t.components.map((c) => c.type)).toEqual([
        'HEADER',
        'LIMITED_TIME_OFFER',
        'BODY',
        'BUTTONS',
    ]);
    expect(t.components[3]).toEqual({
        type: 'BUTTONS',
        buttons: [
            { type: 'COPY_CODE', example: 'WINTER25' },
            {
                type: 'URL',
                text: 'Visit website',
                url: 'https://shop.test/winter',
            },
        ],
    });
});

test('problems follow Meta limits; reuse needs a template only', () => {
    expect(guideProblems(form(), NOW, 1)).toEqual({});
    expect(
        guideProblems(
            form({
                title: 'A very long winter sale',
                coupon_code: 'WINTERSALE2026XX',
                cta_url: 'shop',
                body: 'Hi {{1}}',
            }),
            NOW,
            2,
        ),
    ).toEqual({
        title: 'titleLong',
        coupon_code: 'couponLong',
        cta_url: 'url',
        body_examples: 'example',
        account_id: 'account',
    });
    expect(guideProblems(form({ mode: 'reuse', cta_url: '' }), NOW, 2)).toEqual(
        { template_id: 'template' },
    );
});

test('the request: a new template from the offer, or the reused one', () => {
    const b = guideBody(
        form({
            body: 'Hi {{1}}',
            body_examples: ['Ece'],
            image_asset_id: 'img',
        }),
    );
    expect(b).toMatchObject({
        title: 'Winter sale',
        coupon_code: 'WINTER25',
        image_asset_id: 'img',
        template: {
            language: 'tr',
            header: 'image',
            body: 'Hi {{1}}',
            body_examples: ['Ece'],
            button_text: 'Visit website',
        },
    });
    const r = guideBody(form({ mode: 'reuse', template_id: 'tpl' }));
    expect(r.template).toBeUndefined();
    expect(r.template_id).toBe('tpl');
    expect(fieldOfServer('template.body')).toBe('body');
    expect(fieldOfServer('image_asset_id')).toBe('image');
});

test('approval and reusable templates', () => {
    expect(approvalOf({ status: 'PENDING' })).toBe('pending');
    expect(approvalOf({ status: 'APPROVED' })).toBe('approved');
    expect(approvalOf(undefined)).toBe('none');
    const tpl = (id: string, status: string, at = '') =>
        ({ id, status, components: LTO, synced_at: at }) as never;
    expect(
        reusableTemplates([
            tpl('a', 'APPROVED', '2026-01-01'),
            tpl('b', 'PENDING'),
            tpl('c', 'APPROVED', '2026-06-01'),
        ]).map((x: { id: string }) => x.id),
    ).toEqual(['c', 'a']);
});

test('a campaign from an offer: no countdown or coupon to fill, offer_id sent', () => {
    const offer = {
        id: 'o1',
        coupon_code: 'WINTER25',
        image_url: null,
        image_media_id: null,
        image_asset_id: null,
    } as never;
    expect(offerFills(offer)).toEqual({
        expiration: true,
        coupon: true,
        media: false,
    });
    const template = {
        name: 'xmas_lto',
        language: 'tr',
        status: 'APPROVED',
        components: LTO,
    } as never;
    const s = {
        name: 'Winter sale',
        phoneNumberId: 'pn1',
        audienceKind: 'all' as const,
        classes: [],
        values: emptyValues(),
        template,
        offer,
    };
    expect(wizardProblems(s).map((p) => p.reason)).toEqual([]);
    expect(
        wizardProblems({ ...s, offer: undefined }).map((p) => p.reason),
    ).toEqual(['values', 'values']);
    expect(createBody(s).offer_id).toBe('o1');
});

test("a new offer goes to the newest template's account", () => {
    const tpl = (account_id: string, synced_at: string) =>
        ({ account_id, synced_at }) as Parameters<
            typeof defaultAccount
        >[1][number];
    const accounts = [{ id: 'a1' }, { id: 'a2' }];
    expect(
        defaultAccount(accounts, [
            tpl('a1', '2026-12-01T00:00:00Z'),
            tpl('a2', '2026-12-05T00:00:00Z'),
            tpl('gone', '2026-12-07T00:00:00Z'),
        ]),
    ).toBe('a2');
    expect(defaultAccount(accounts, [])).toBe('a1');
    expect(defaultAccount([], [])).toBe('');
});
