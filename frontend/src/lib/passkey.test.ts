import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    b64urlToBytes,
    bytesToB64url,
    creationOptions,
    deviceName,
    requestOptions,
} from './passkey.ts';

test('base64url round trip without padding', () => {
    for (const n of [0, 1, 2, 3, 16, 31, 32, 65]) {
        const bytes = new Uint8Array(n).map((_, i) => (i * 37 + 250) % 256);
        const s = bytesToB64url(bytes);
        assert.doesNotMatch(s, /[+/=]/);
        assert.deepEqual([...b64urlToBytes(s)], [...bytes]);
    }
});

test('creation options decode the challenge, user handle and exclusions', () => {
    const o = creationOptions({
        challenge: 'AAEC',
        rp: { id: 'messora.tech', name: 'Messora' },
        user: { id: '_-8', name: 'ada@example.com', displayName: 'Ada' },
        excludeCredentials: [{ id: 'AQ', type: 'public-key' }],
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    });
    assert.deepEqual(
        [...new Uint8Array(o.challenge as ArrayBuffer)],
        [0, 1, 2],
    );
    assert.deepEqual([...new Uint8Array(o.user.id as ArrayBuffer)], [255, 239]);
    assert.equal(o.user.name, 'ada@example.com');
    assert.equal(o.rp.id, 'messora.tech');
    assert.equal(o.excludeCredentials?.length, 1);
});

test('request options for a usernameless sign-in', () => {
    const o = requestOptions({
        challenge: 'AAEC',
        rpId: 'messora.tech',
        userVerification: 'required',
    });
    assert.equal(o.rpId, 'messora.tech');
    assert.equal(o.userVerification, 'required');
    assert.deepEqual(o.allowCredentials, []);
});

test('device names', () => {
    assert.equal(
        deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'),
        'Mac',
    );
    assert.equal(
        deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'),
        'iPhone',
    );
    assert.equal(deviceName('curl/8'), 'Passkey');
});
