import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    approvalOf,
    defaultAccount,
    defaultEnd,
    emptyGuide,
    endPresets,
    fieldOfServer,
    guideBody,
    guideProblems,
    hasAdvancedError,
    previewComponents,
    recentCoupons,
    reusableTemplates,
    suggestedName,
    webAddress,
    type GuideForm,
} from './guide.ts';
import type { Offer, Template } from '../../../../../lib/types';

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

test('the offer ends a week ahead at the end of the day by default', () => {
    const end = defaultEnd(NOW);
    assert.equal(end.getDate(), 15);
    assert.equal(end.getHours(), 23);
    assert.equal(end.getMinutes(), 59);
    const f = form();
    assert.equal(f.ends_at, end.toISOString());
    assert.equal(f.publish, true);
    assert.equal(f.mode, 'new');
});

test('end presets skip "tonight" in the last hour of the day', () => {
    assert.deepEqual(
        endPresets(NOW).map((p) => p.key),
        ['tonight', 'days3', 'week', 'weeks2'],
    );
    const late = new Date(2026, 11, 8, 23, 10);
    assert.equal(endPresets(late)[0]!.key, 'days3');
});

test('recent coupons are the newest unique codes', () => {
    const o = (code: string | null, at: string) =>
        ({ coupon_code: code, created_at: at }) as Offer;
    assert.deepEqual(
        recentCoupons([
            o('OLD10', '2026-11-01T00:00:00Z'),
            o('NEW20', '2026-12-01T00:00:00Z'),
            o(null, '2026-12-02T00:00:00Z'),
            o('OLD10', '2026-11-20T00:00:00Z'),
        ]),
        ['NEW20', 'OLD10'],
    );
});

test('suggested names follow the server: offer_<title>_<MMDD>_<HHMM>', () => {
    const at = new Date(Date.UTC(2026, 11, 8, 15, 30));
    assert.equal(
        suggestedName('Kış İndirimi', at),
        'offer_kis_indirimi_1208_1530',
    );
    assert.equal(
        suggestedName('Été à Paris', at),
        'offer_ete_a_paris_1208_1530',
    );
    assert.equal(suggestedName('🎁', at), 'offer_deal_1208_1530');
});

test('the preview reuses the coupon and the link as the buttons', () => {
    const c = previewComponents(form({ header: 'image' }));
    assert.deepEqual(
        c.map((x) => x.type),
        ['HEADER', 'LIMITED_TIME_OFFER', 'BODY', 'BUTTONS'],
    );
    assert.deepEqual(c[3], {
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
    const noCoupon = previewComponents(form({ coupon_code: '' }));
    assert.equal(
        (noCoupon.at(-1)!.buttons as unknown[]).length,
        1,
        'no copy code button without a coupon',
    );
});

test('problems: Meta limits and the required link', () => {
    assert.deepEqual(guideProblems(form(), NOW, 1), {});
    const e = guideProblems(
        form({
            title: 'A very long winter sale',
            coupon_code: 'WINTERSALE2026XX',
            cta_url: 'shop',
            body: 'Hi {{1}}!',
            header: 'image',
            ends_at: new Date(NOW.getTime() - 1).toISOString(),
        }),
        NOW,
        2,
    );
    assert.deepEqual(e, {
        title: 'titleLong',
        coupon_code: 'couponLong',
        cta_url: 'url',
        'example-0': 'example',
        image: 'image',
        ends_at: 'ends',
        account_id: 'account',
    });
    // Reusing a template: only the offer's own fields and the template.
    assert.deepEqual(
        guideProblems(
            form({
                mode: 'reuse',
                title: 'A very long winter sale',
                cta_url: '',
            }),
            NOW,
            2,
        ),
        { template_id: 'template' },
    );
});

test('www addresses get https', () => {
    const f = form({ cta_url: ' www.shop.test/winter ' });
    assert.deepEqual(guideProblems(f, NOW, 1), {});
    assert.equal(guideBody(f).cta_url, 'https://www.shop.test/winter');
    assert.equal(webAddress('https://shop.test'), 'https://shop.test');
    assert.equal(webAddress('www.shop'), 'www.shop');
});

test('the request: a new template, or the reused one', () => {
    const b = guideBody(
        form({ body: 'Hi {{1}}!', body_examples: ['Ece'], name: ' ' }),
    );
    assert.equal(b.title, 'Winter sale');
    assert.equal(b.status, 'scheduled');
    assert.equal(b.coupon_code, 'WINTER25');
    assert.equal(b.template_id, undefined);
    assert.deepEqual(b.template, {
        language: 'tr',
        body: 'Hi {{1}}!',
        button_text: 'Visit website',
        header: 'none',
        body_examples: ['Ece'],
    });
    const r = guideBody(form({ mode: 'reuse', template_id: 'tpl' }));
    assert.equal(r.template, undefined);
    assert.equal(r.template_id, 'tpl');
});

test('the departments of a new template: optional, never of a reused one', () => {
    assert.ok(!('department_ids' in guideBody(form()).template!));
    const chosen = { department_ids: ['d1', 'd2'] };
    assert.deepEqual(guideBody(form(chosen)).template?.department_ids, [
        'd1',
        'd2',
    ]);
    const r = guideBody(form({ ...chosen, mode: 'reuse', template_id: 'tpl' }));
    assert.equal(r.template, undefined);
    assert.equal(fieldOfServer('template.department_ids'), 'department_ids');
});

test('server field names map onto the form', () => {
    assert.equal(fieldOfServer('template.body'), 'body');
    assert.equal(fieldOfServer('template.body_examples'), 'example-0');
    assert.equal(fieldOfServer('image_asset_id'), 'image');
    assert.equal(fieldOfServer('title'), 'title');
});

test('approval and reusable templates', () => {
    assert.equal(approvalOf({ status: 'PENDING' }), 'pending');
    assert.equal(approvalOf({ status: 'APPROVED' }), 'approved');
    assert.equal(approvalOf({ status: 'REJECTED' }), 'rejected');
    assert.equal(approvalOf(undefined), 'none');
    const lto = [
        { type: 'LIMITED_TIME_OFFER', limited_time_offer: { text: 'x' } },
        { type: 'BODY', text: 'x' },
    ];
    const tpl = (id: string, status: string, components: unknown[], at = '') =>
        ({ id, status, components, synced_at: at }) as unknown as Template;
    assert.deepEqual(
        reusableTemplates([
            tpl('a', 'APPROVED', lto, '2026-01-01'),
            tpl('b', 'PENDING', lto),
            tpl('c', 'APPROVED', [{ type: 'BODY', text: 'x' }]),
            tpl('d', 'APPROVED', lto, '2026-06-01'),
        ]).map((x) => x.id),
        ['d', 'a'],
    );
});

test("a new offer goes to the newest template's account, so none is required", () => {
    const accounts = [{ id: 'a1' }, { id: 'a2' }];
    const tpl = (account_id: string, synced_at: string) =>
        ({ account_id, synced_at }) as Template;
    assert.equal(
        defaultAccount(accounts, [
            tpl('a1', '2026-12-01T00:00:00Z'),
            tpl('a2', '2026-12-05T00:00:00Z'),
            tpl('gone', '2026-12-07T00:00:00Z'),
        ]),
        'a2',
    );
    assert.equal(defaultAccount(accounts, []), 'a1');
    assert.equal(defaultAccount([], []), '');
    // With the default chosen the form has no account problem.
    assert.deepEqual(guideProblems(form({ account_id: 'a1' }), NOW, 2), {});
});

test('an error under "Advanced options" opens it', () => {
    assert.equal(hasAdvancedError({ account_id: 'x' }), true);
    assert.equal(hasAdvancedError({ title: 'x' }), false);
});
