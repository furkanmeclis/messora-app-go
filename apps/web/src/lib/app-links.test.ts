import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    aasaComponents,
    appleAppIds,
    appleAppSiteAssociation,
    assetLinks,
    associationResponse,
    fingerprints,
    opensApp,
} from './app-links.ts';

const FP =
    '14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5';

test('fingerprints are normalised, deduplicated and checked', () => {
    const plain = FP.replace(/:/g, '').toLowerCase();
    assert.deepEqual(fingerprints(`${FP}, ${plain}`), [FP]);
    assert.deepEqual(fingerprints('AA:BB, not-a-key'), []);
    assert.deepEqual(fingerprints(undefined), []);
});

test('assetlinks.json needs at least one certificate', () => {
    assert.equal(assetLinks({}), null);
    assert.equal(assetLinks({ MOBILE_ANDROID_CERT_SHA256: 'AA:BB' }), null);
    assert.deepEqual(assetLinks({ MOBILE_ANDROID_CERT_SHA256: FP }), [
        {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
                namespace: 'android_app',
                package_name: 'tech.messora.app',
                sha256_cert_fingerprints: [FP],
            },
        },
    ]);
    const other = assetLinks({
        MOBILE_ANDROID_PACKAGE: 'tech.messora.staging',
        MOBILE_ANDROID_CERT_SHA256: FP,
    });
    assert.equal(other?.[0]?.target.package_name, 'tech.messora.staging');
    assert.equal(
        assetLinks({
            MOBILE_ANDROID_PACKAGE: 'no spaces',
            MOBILE_ANDROID_CERT_SHA256: FP,
        }),
        null,
    );
});

test('the AASA file names valid app IDs only', () => {
    assert.deepEqual(
        appleAppIds('ABCDE12345.tech.messora.app, abc.tech.messora.app'),
        ['ABCDE12345.tech.messora.app'],
    );
    assert.equal(appleAppSiteAssociation({}), null);
    const aasa = appleAppSiteAssociation({
        MOBILE_APPLE_APP_IDS: 'ABCDE12345.tech.messora.app',
    });
    assert.deepEqual(aasa?.applinks.details[0]?.appIDs, [
        'ABCDE12345.tech.messora.app',
    ]);
    assert.deepEqual(aasa?.applinks.details[0]?.components, aasaComponents());
});

test('components cover a prefix, its sub-paths and the token pages', () => {
    const c = aasaComponents({
        exact: ['/'],
        prefixes: ['/inbox'],
        tokens: ['/invite'],
    });
    assert.deepEqual(c, [
        { '/': '/' },
        { '/': '/inbox' },
        { '/': '/inbox/*' },
        { '/': '/invite', '?': { token: '?*' } },
    ]);
});

test('which links open the app (docs/DEEP_LINKS.md route map)', () => {
    for (const p of [
        '/',
        '/inbox?status=all&c=91b0',
        '/campaigns/2f6c?workspace=8a1d',
        '/campaigns/new',
        '/support/1',
        '/contacts/import/1',
        '/automations/1',
        '/notifications',
        '/account/notifications',
        '/account/security',
        '/settings/meta',
        '/settings/phone-numbers',
        '/reset-password?token=msr_x&workspace=1',
        '/verify-email?token=msv_x',
        '/invite?token=msi_x',
        '/confirm-email?token=mse_x',
    ]) {
        assert.equal(opensApp(p), true, p);
    }
    for (const p of [
        '/settings/billing',
        '/settings/plan',
        '/settings/api-keys',
        '/settings/webhooks',
        '/settings/email',
        '/settings/privacy',
        '/settings/referrals',
        '/forgot-password',
        '/login',
        '/reset-password',
        '/inboxes',
        '/bff/logo',
        '/.well-known/assetlinks.json',
    ]) {
        assert.equal(opensApp(p), false, p);
    }
});

test('responses: JSON with no redirect, or a plain 404', async () => {
    const ok = associationResponse({ a: 1 });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('content-type'), 'application/json');
    assert.deepEqual(await ok.json(), { a: 1 });
    const none = associationResponse(null);
    assert.equal(none.status, 404);
});
