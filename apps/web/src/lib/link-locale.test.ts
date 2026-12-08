import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { linkLocale } from './link-locale.ts';
import { isSessionEnd } from './session-end.ts';

const ask = (q: string) => linkLocale(new URLSearchParams(q));

describe('linkLocale', () => {
    it('reads the language and keeps the other parameters', () => {
        assert.deepEqual(ask('lang=es&utm_source=site&plan=pro'), {
            locale: 'es',
            search: '?utm_source=site&plan=pro',
        });
        assert.deepEqual(ask('lang=DE'), { locale: 'de', search: '' });
    });
    it('drops a language the panel does not have', () => {
        assert.deepEqual(ask('lang=xx&a=1'), { locale: null, search: '?a=1' });
    });
    it('is null without the parameter', () => {
        assert.equal(ask('next=%2Finbox'), null);
    });
});

describe('isSessionEnd', () => {
    it('knows the ended session only', () => {
        assert.equal(
            isSessionEnd({ status: 401, code: 'SESSION_INVALID' }),
            true,
        );
        assert.equal(
            isSessionEnd({ status: 401, code: 'INVALID_LOGIN' }),
            false,
        );
        assert.equal(isSessionEnd(new Error('x')), false);
        assert.equal(isSessionEnd(null), false);
    });
});
