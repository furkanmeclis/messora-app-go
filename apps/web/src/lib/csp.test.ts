import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assetOrigin, fileCsp, panelCsp, type CspInput } from './csp.ts';

const base: CspInput = {
    nonce: 'abc',
    dev: false,
    socket: 'wss://app.messora.tech',
    logos: 'https://*.messora.tech',
    meta: null,
    turnstile: '',
    paytr: '',
    remoteImages: false,
    framedBySelf: false,
    assetOrigin: '',
};

function directives(csp: string): Map<string, string> {
    return new Map(
        csp.split('; ').map((d) => {
            const [name, ...rest] = d.split(' ');
            return [name!, rest.join(' ')];
        }),
    );
}

test('without a CDN the policy keeps files to the own origin', () => {
    const csp = panelCsp(base);
    assert.equal(
        csp,
        [
            "default-src 'self'",
            "script-src 'self' 'nonce-abc' 'strict-dynamic'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob: https://*.whatsapp.net https://*.fbcdn.net https://*.fbsbx.com https://*.cdninstagram.com https://*.messora.tech",
            "media-src 'self' blob:",
            "font-src 'self'",
            "connect-src 'self' wss://app.messora.tech",
            "worker-src 'self'",
            "frame-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
        ].join('; '),
    );
});

test('the CDN origin is allowed for images and media only', () => {
    const d = directives(
        panelCsp({ ...base, assetOrigin: 'https://cdn.messora.tech' }),
    );
    assert.equal(
        d.get('img-src'),
        "'self' data: blob: https://*.whatsapp.net https://*.fbcdn.net https://*.fbsbx.com https://*.cdninstagram.com https://*.messora.tech https://cdn.messora.tech",
    );
    assert.equal(d.get('media-src'), "'self' blob: https://cdn.messora.tech");
    // Nothing reads the files' bytes from the CDN: no connect-src entry.
    assert.equal(d.get('connect-src'), "'self' wss://app.messora.tech");
    assert.equal(d.get('default-src'), "'self'");
    for (const k of ['script-src', 'frame-src', 'font-src', 'worker-src']) {
        assert.ok(!d.get(k)!.includes('cdn.messora.tech'), k);
    }
});

test('page-specific sources stay where they were', () => {
    const d = directives(
        panelCsp({
            ...base,
            dev: true,
            meta: {
                script: 'https://connect.facebook.net',
                img: 'https://www.facebook.com',
                connect: 'https://graph.facebook.com',
                frame: 'https://www.facebook.com',
            },
            turnstile: 'https://challenges.cloudflare.com',
            paytr: 'https://www.paytr.com',
            remoteImages: true,
            framedBySelf: true,
            assetOrigin: 'https://cdn.messora.tech',
        }),
    );
    assert.equal(
        d.get('script-src'),
        "'self' 'nonce-abc' 'strict-dynamic' https://connect.facebook.net https://challenges.cloudflare.com 'unsafe-eval'",
    );
    assert.equal(
        d.get('img-src'),
        "'self' data: blob: https: https://*.messora.tech https://cdn.messora.tech https://www.facebook.com",
    );
    assert.equal(
        d.get('connect-src'),
        "'self' wss://app.messora.tech https://graph.facebook.com ws: wss:",
    );
    assert.equal(
        d.get('frame-src'),
        "'self' https://www.facebook.com https://www.paytr.com https://challenges.cloudflare.com",
    );
    assert.equal(d.get('frame-ancestors'), "'self'");
});

test('PUBLIC_ASSET_BASE_URL becomes an origin', () => {
    assert.equal(assetOrigin(undefined, true), '');
    assert.equal(assetOrigin('  ', true), '');
    assert.equal(
        assetOrigin('https://cdn.messora.tech', true),
        'https://cdn.messora.tech',
    );
    assert.equal(
        assetOrigin('https://CDN.Messora.tech/assets/', true),
        'https://cdn.messora.tech',
    );
    assert.equal(
        assetOrigin('https://cdn.example.com:8443', true),
        'https://cdn.example.com:8443',
    );
    // Plain http only when the panel itself runs on http.
    assert.equal(
        assetOrigin('http://localhost:9000', false),
        'http://localhost:9000',
    );
    assert.equal(assetOrigin('http://cdn.example.com', true), null);
});

test('unusable PUBLIC_ASSET_BASE_URL values are rejected', () => {
    for (const v of [
        'cdn.messora.tech',
        'ftp://cdn.messora.tech',
        'javascript:alert(1)',
        'https://user:pw@cdn.messora.tech',
        'https://cdn.messora.tech/?x=1',
        'https://cdn.messora.tech/#x',
        "https://cdn.messora.tech'; script-src *",
        'https://*.messora.tech',
    ]) {
        assert.equal(assetOrigin(v, true), null, v);
    }
});

test('every page loads Meta images, and no other remote ones', () => {
    assert.equal(
        directives(panelCsp(base)).get('img-src'),
        "'self' data: blob: https://*.whatsapp.net https://*.fbcdn.net https://*.fbsbx.com https://*.cdninstagram.com https://*.messora.tech",
    );
});

test('stored files are confined, pages are not', () => {
    for (const p of ['/bff/library/a1', '/bff/media/c1/m1']) {
        assert.equal(fileCsp(p), "default-src 'none'; sandbox", p);
    }
    for (const p of ['/library', '/bff/library-upload', '/inbox']) {
        assert.equal(fileCsp(p), undefined, p);
    }
});
