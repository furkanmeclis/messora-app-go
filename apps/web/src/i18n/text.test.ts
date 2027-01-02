import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNumbers } from './numbers.ts';
import { fold, inSentence } from './text.ts';

test('labels inside a sentence keep acronyms and Turkish letters', () => {
    assert.equal(inSentence('Team members'), 'team members');
    assert.equal(inSentence('API anahtarları'), 'API anahtarları');
    assert.equal(inSentence('Ora kredileri'), 'Ora kredileri');
    assert.equal(inSentence('Oran'), 'oran');
    assert.equal(inSentence('İstekler'), 'istekler');
    assert.equal(inSentence('Image'), 'image');
});

test('search text folds case, Turkish letters and accents', () => {
    for (const s of ['İstanbul', 'ISTANBUL', 'istanbul', 'Istanbul']) {
        assert.equal(fold(s), 'istanbul');
    }
    assert.equal(fold('Işık Çağrı Öğün Şu'), 'isik cagri ogun su');
});

test('numbers, percentages and amounts follow the language', () => {
    const en = createNumbers('en');
    const tr = createNumbers('tr');
    assert.equal(en.number(1234.56, 1), '1,234.6');
    assert.equal(tr.number(1234.56, 1), '1.234,6');
    assert.equal(en.percent(0.125), '12.5%');
    assert.equal(tr.percent(0.125), '%12,5');
    assert.equal(tr.amount('1234.5', 'USD'), '1.234,5 USD');
    assert.equal(en.number(null), '—');
    assert.equal(en.amount('', 'USD'), '—');
});
