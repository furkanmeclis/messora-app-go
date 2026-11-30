import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    legacyTemplateName,
    templateView,
    type TemplateSnapshot,
} from './template-snapshot.ts';

const url = (id: string) => `/bff/media/conv/${id}`;

test('text template with buttons maps header, body values, footer and resolved buttons', () => {
    const s: TemplateSnapshot = {
        version: 1,
        source: 'sent',
        name: 'order_update',
        language: 'tr',
        category: 'UTILITY',
        header: {
            format: 'TEXT',
            text: {
                text: 'Sipariş 42',
                raw_text: 'Sipariş {{1}}',
                params: { '1': '42' },
            },
        },
        body: {
            text: 'Merhaba Ali',
            raw_text: 'Merhaba {{1}}',
            params: { '1': 'Ali' },
        },
        footer: 'Messora',
        buttons: [
            { type: 'QUICK_REPLY', text: 'Tamam', payload: 'ok' },
            {
                type: 'URL',
                text: 'Takip',
                url: 'https://shop.example/track/42',
            },
            {
                type: 'PHONE_NUMBER',
                text: 'Ara',
                phone_number: '+905551112233',
            },
        ],
    };
    const v = templateView(s, url);
    assert.equal(v.missing, false);
    assert.equal(v.reconstructed, false);
    assert.equal(v.parsed.headerFormat, 'TEXT');
    assert.equal(v.parsed.header, 'Sipariş {{1}}');
    assert.equal(v.parsed.body, 'Merhaba {{1}}');
    assert.deepEqual(v.body, { '1': 'Ali' });
    assert.deepEqual(v.header, { '1': '42' });
    assert.equal(v.parsed.footer, 'Messora');
    assert.deepEqual(
        v.parsed.buttons.map((b) => [b.type, b.text, b.url]),
        [
            ['QUICK_REPLY', 'Tamam', undefined],
            ['URL', 'Takip', 'https://shop.example/track/42'],
            ['PHONE_NUMBER', 'Ara', undefined],
        ],
    );
    assert.equal(v.parsed.buttons[2]!.phone_number, '+905551112233');
});

test('media header uses the stored copy, else the link', () => {
    const base: TemplateSnapshot = {
        version: 1,
        source: 'sent',
        name: 'promo',
        language: 'en',
        header: { format: 'IMAGE', media: { id: 'm1', file_id: 'f1' } },
    };
    assert.equal(templateView(base, url).mediaSrc, '/bff/media/conv/f1');
    const linked = {
        ...base,
        header: {
            format: 'DOCUMENT' as const,
            media: { link: 'https://cdn.example/a.pdf', filename: 'a.pdf' },
        },
    };
    const v = templateView(linked, url);
    assert.equal(v.mediaSrc, 'https://cdn.example/a.pdf');
    assert.equal(v.mediaName, 'a.pdf');
});

test('media library header: image through the library, others keep the fallback', () => {
    const asset = (id: string) => `/bff/library/${id}?conversation=conv`;
    const s: TemplateSnapshot = {
        version: 1,
        source: 'sent',
        name: 'promo',
        language: 'tr',
        header: {
            format: 'IMAGE',
            media: {
                asset_id: 'a1',
                mime_type: 'image/png',
                filename: 'kampanya.png',
            },
        },
        cards: [
            { header: { format: 'IMAGE', media: { asset_id: 'a2' } } },
            { header: { format: 'VIDEO', media: { asset_id: 'a3' } } },
        ],
    };
    const v = templateView(s, url, asset);
    assert.equal(v.mediaSrc, '/bff/library/a1?conversation=conv');
    assert.deepEqual(v.cardMedia, [
        '/bff/library/a2?conversation=conv',
        undefined,
    ]);
    // Without a library address there is nothing to draw.
    assert.equal(templateView(s, url).mediaSrc, undefined);
    const doc = templateView(
        {
            ...s,
            header: {
                format: 'DOCUMENT',
                media: {
                    asset_id: 'a4',
                    mime_type: 'application/pdf',
                    filename: 'katalog.pdf',
                },
            },
        },
        url,
        asset,
    );
    assert.equal(doc.mediaSrc, undefined);
    assert.equal(doc.mediaName, 'katalog.pdf');
    // A stored copy (direct upload) still wins.
    assert.equal(
        templateView(
            {
                ...s,
                header: {
                    format: 'IMAGE',
                    media: { id: 'm1', file_id: 'f1' },
                },
            },
            url,
            asset,
        ).mediaSrc,
        '/bff/media/conv/f1',
    );
});

test('authentication: code, expiry and OTP button', () => {
    const v = templateView(
        {
            version: 1,
            source: 'sent',
            name: 'otp',
            language: 'tr',
            category: 'AUTHENTICATION',
            body: {
                text: '*482913* doğrulama kodunuzdur.',
                raw_text: '*{{1}}* doğrulama kodunuzdur.',
                params: { '1': '482913' },
            },
            buttons: [
                {
                    type: 'OTP',
                    text: 'Kodu kopyala',
                    otp_type: 'copy_code',
                    code: '482913',
                },
            ],
            authentication: {
                code: '482913',
                security_recommendation: true,
                code_expiration_minutes: 5,
            },
        },
        url,
    );
    assert.equal(v.otp, '482913');
    assert.equal(v.parsed.codeExpirationMinutes, 5);
    assert.equal(v.parsed.securityRecommendation, true);
    assert.equal(v.parsed.buttons[0]!.otp_type, 'COPY_CODE');
    assert.equal(v.parsed.buttons[0]!.code, '482913');
});

test('carousel cards, limited-time offer and coupon', () => {
    const v = templateView(
        {
            version: 1,
            source: 'sent',
            name: 'lto',
            language: 'en',
            body: { text: 'Hi', raw_text: 'Hi' },
            limited_time_offer: {
                text: 'Ends soon',
                has_expiration: true,
                expiration_time_ms: 1_900_000_000_000,
            },
            buttons: [{ type: 'COPY_CODE', code: 'SALE10' }],
            cards: [
                {
                    header: {
                        format: 'IMAGE',
                        media: { id: 'c1', file_id: 'fc1' },
                    },
                    body: {
                        text: 'Card Ali',
                        raw_text: 'Card {{1}}',
                        params: { '1': 'Ali' },
                    },
                    buttons: [{ type: 'QUICK_REPLY', text: 'Buy' }],
                },
                { header: { format: 'VIDEO', media: { id: 'c2' } } },
            ],
        },
        url,
    );
    assert.deepEqual(v.parsed.lto, { text: 'Ends soon', hasExpiration: true });
    assert.equal(v.expiresAt, 1_900_000_000_000);
    assert.equal(v.coupon, 'SALE10');
    assert.equal(v.parsed.cards.length, 2);
    assert.deepEqual(v.cards, [{ '1': 'Ali' }, {}]);
    assert.deepEqual(v.cardMedia, ['/bff/media/conv/fc1', undefined]);
    assert.equal(v.parsed.cards[1]!.headerFormat, 'VIDEO');
});

test('reconstructed and missing snapshots', () => {
    const r = templateView(
        {
            version: 1,
            source: 'reconstructed',
            missing_params: true,
            name: 'hello',
            language: 'tr',
            body: { text: 'Hi {{1}}', raw_text: 'Hi {{1}}' },
        },
        url,
    );
    assert.equal(r.reconstructed, true);
    assert.equal(r.missingParams, true);
    assert.deepEqual(r.body, {});
    const m = templateView(
        { version: 1, source: 'missing', name: 'gone', language: 'tr' },
        url,
    );
    assert.equal(m.missing, true);
    assert.equal(m.parsed.body, '');
});

test('legacy bodies', () => {
    assert.equal(
        legacyTemplateName('[template] otopoly_contract_otp'),
        'otopoly_contract_otp',
    );
    assert.equal(legacyTemplateName('Merhaba'), undefined);
});
