import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validationMessages as english } from './messages/en/validation.ts';
import { validationMessages } from './messages/tr/validation.ts';
import { storedError, storedErrors } from './stored-errors.ts';
import { validationMessage } from './validation.ts';

test('validation messages are translated by their text', () => {
    assert.equal(
        validationMessage('tr', 'Name is required.'),
        'Ad zorunludur.',
    );
    assert.equal(
        validationMessage('en', 'Name is required.'),
        'Name is required.',
    );
    assert.equal(
        validationMessage('tr', 'The file is larger than 25 MB.'),
        'Dosya 25 MB’tan büyük.',
    );
    assert.equal(
        validationMessage('tr', 'Column "Phone" is not in the file.'),
        '“Phone” sütunu dosyada yok.',
    );
    assert.equal(
        validationMessage('tr', 'The template needs a value for {{name}}.'),
        'Şablon {{name}} için bir değer istiyor.',
    );
    assert.equal(
        validationMessage(
            'tr',
            '{{Ad}}: named variables use lowercase letters, digits and underscores, e.g. {{first_name}}.',
        ),
        '{{Ad}}: adlı değişkenlerde küçük harf (a–z), rakam ve alt çizgi kullanılır, örneğin {{first_name}}.',
    );
    assert.equal(
        validationMessage('tr', 'This destination is not allowed: private'),
        'Bu hedefe izin verilmiyor: private',
    );
    assert.equal(validationMessage('tr', 'Something new.'), 'Something new.');
});

test('English messages of the API call the assistant Ora, as the panel does', () => {
    assert.equal(
        validationMessage('en', 'Unknown AI profile.'),
        'Unknown Ora profile.',
    );
    const old = Object.keys(validationMessages).filter(
        (en) => /\bAI\b/.test(en) && /\bAI\b/.test(english[en] ?? en),
    );
    // Only the legal notice says what Ora is.
    assert.deepEqual(
        old.filter((en) => !/disclos/i.test(en)),
        [],
    );
});

test('request schema messages are reworded for people', () => {
    const cases: [string, string, string][] = [
        [
            'minimum string length is 1',
            'This field is required.',
            'Bu alan zorunlu.',
        ],
        [
            'minimum string length is 3',
            'Enter at least 3 characters.',
            'En az 3 karakter girin.',
        ],
        [
            'number must be at most 100',
            'Enter 100 or less.',
            'En fazla 100 girin.',
        ],
        [
            'string doesn\'t match the format "email" (regexp)',
            'Enter a valid e-mail address.',
            'Geçerli bir e-posta adresi girin.',
        ],
        [
            'string doesn\'t match the regular expression "^[a-z]+$"',
            'The format is not valid.',
            'Biçim geçerli değil.',
        ],
    ];
    for (const [message, en, tr] of cases) {
        assert.equal(validationMessage('en', message), en);
        assert.equal(validationMessage('tr', message), tr);
    }
});

test('every listed validation message still exists in the API', () => {
    const root = join(import.meta.dirname, '../../../backend/internal');
    const go = readdirSync(root, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.go') && !/_test\.go$|\.gen\.go$/.test(f))
        .map((f) => readFileSync(join(root, f), 'utf8'))
        .join('\n');
    const stale = [
        ...Object.keys(validationMessages),
        ...Object.keys(english),
    ].filter((en) => !go.includes(JSON.stringify(en)));
    assert.deepEqual(stale, []);
});

test('stored problems are translated by their text', () => {
    assert.equal(
        storedError(
            'tr',
            'The access token lacks the permission whatsapp_business_messaging.',
        ),
        'Erişim anahtarının bir izni eksik. Eksik olan: whatsapp_business_messaging. Meta’nın Business Settings sayfasında bu izni içeren yeni bir anahtar oluşturun.',
    );
    for (const en of Object.keys(storedErrors)) {
        assert.notEqual(
            storedError('tr', en.replace(/%d/g, '7').replace(/%[sq]/g, 'x')),
            en,
        );
    }
});
