import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { locales } from './config.ts';
import { metaEvent, metaLine, metaProblem } from './meta-texts.gen.ts';

const read = (p: string) =>
    readFileSync(new URL(`../../../../${p}`, import.meta.url), 'utf8');

test('the copies are the shared source (make meta-texts)', () => {
    const source = read('packages/meta-texts/meta-texts.ts');
    for (const app of ['web', 'mobile'])
        assert.equal(
            read(`apps/${app}/src/i18n/meta-texts.gen.ts`),
            source,
            app,
        );
});

// Every reason the API can store (errors.go, token.go, onboarding.go) has a
// text of its own, with its values filled in.
test('problems the API stores are explained in every language', () => {
    const go =
        read('apps/backend/internal/modules/whatsapp/errors.go') +
        read('apps/backend/internal/modules/channels/token.go') +
        read('apps/backend/internal/modules/channels/reconnect.go') +
        read('apps/backend/internal/modules/channels/onboarding.go');
    const texts = [
        ...go.matchAll(
            /"((?:The access token|The stored access|Meta (?:rejected|has restricted|did not report|says this)|The phone number is not|This token|Disconnected from|Connecting through)(?:[^"\\]|\\.)*)"/g,
        ),
    ].map((m) =>
        m[1]!
            .replace('%q', '"Shop"')
            .replace(/%s/g, () => '2027-01-27')
            .replace(/(permission )$/, '$1whatsapp_business_messaging.')
            .replace(
                /^Meta says this access token is not valid$/,
                '$&. Create a System User token in Business Settings (it never expires).',
            ),
    );
    assert.ok(texts.length >= 10, `${texts.length} texts`);
    for (const text of texts) {
        assert.notEqual(metaProblem('en', text).kind, 'unknown', text);
        for (const l of locales.filter((x) => x !== 'en'))
            assert.notEqual(
                metaLine(metaProblem(l, text)),
                metaLine(metaProblem('en', text)),
                `${l}: ${text}`,
            );
    }
});

test('dates and codes read naturally; unknown codes stay visible', () => {
    const warn =
        'This token expires on 2027-01-27. A System User token (Business Settings → System users → Generate token) never expires; replace it before then.';
    assert.equal(
        metaProblem('tr', warn).title,
        'Erişim anahtarının süresi 27 Ocak 2027 tarihinde doluyor',
    );
    assert.equal(
        metaProblem('de', warn).title,
        'Das Zugriffstoken läuft am 27. Januar 2027 ab',
    );
    const known = metaProblem('en', 'meta api error 131056 (http 400): x');
    assert.deepEqual([known.kind, known.code], ['busy', '131056']);
    const odd = metaProblem('tr', 'meta api error 99999 (http 400): Odd thing');
    assert.deepEqual(
        [odd.kind, odd.code, odd.detail],
        ['unknown', '99999', 'Odd thing'],
    );
});

test('account events are sentences, never raw names', () => {
    assert.equal(
        metaEvent('en', {
            kind: 'template_change',
            template: 'welcome',
            status: 'APPROVED',
            quality: 'UNKNOWN',
        }).title,
        'Template approved: welcome',
    );
    // An older server sends only the kind.
    assert.equal(
        metaEvent('tr', { kind: 'template_change' }).title,
        'Bir mesaj şablonu değişti',
    );
    assert.equal(
        metaEvent('en', { kind: 'quality_rating_change', quality: 'RED' }).tone,
        'danger',
    );
    const odd = metaEvent('en', { kind: 'something.new' });
    assert.deepEqual([odd.kind, odd.code], ['unknown', 'something.new']);
    assert.ok(!odd.title.includes('something'));
});
