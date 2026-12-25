import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { attrName, guess, suggest } from './mapping.ts';

const go = (f: string) =>
    readFileSync(
        new URL(
            `../../../../../../backend/internal/modules/contacts/${f}`,
            import.meta.url,
        ),
        'utf8',
    );

test('columns are recognised by name', () => {
    assert.deepEqual(
        ['Cep Tel', 'Adı Soyadı', 'E-Posta', 'Etiketler', 'Değişken 2'].map(
            guess,
        ),
        ['phone', 'name', 'email', 'tags', 'var2'],
    );
    // Anything else becomes a custom field with the column's name.
    assert.deepEqual(suggest(['Telefon', 'Şehir', 'Notlar', 'Mobil', '']), [
        { target: 'phone', attr: 'telefon' },
        { target: 'attr', attr: 'sehir' },
        { target: 'attr', attr: 'notlar' },
        { target: 'skip', attr: 'mobil' },
        { target: 'skip', attr: '' },
    ]);
    assert.equal(attrName('attr:Müşteri No'), 'musteri_no');
});

test('column names in the panel languages are recognised', () => {
    for (const [header, want] of [
        ['Müşteri Adı', 'name'],
        ['Ad Soyad', 'name'],
        ['Customer name', 'name'],
        ['Kunde', 'name'],
        ['Nombre', 'name'],
        ['Telefon', 'phone'],
        ['Cep Telefonu', 'phone'],
        ['Numara', 'phone'],
        ['Handynummer', 'phone'],
        ['Numéro de téléphone', 'phone'],
        ['Number of orders', 'attr'],
        ['E-posta', 'email'],
        ['E-Mail', 'email'],
        ['Kampanya izni', 'consent'],
        ['E-posta izni', 'consent'],
        ['Etiketler', 'tags'],
        ['var3', 'var3'],
        ['Şirket adı', 'attr'],
    ] as const)
        assert.equal(guess(header), want, header);
});

test('a consent column is taken from any file but an export', () => {
    for (const h of ['Pazarlama izni', 'Marketing consent'])
        assert.equal(suggest(['Telefon', h])[1]!.target, 'consent', h);
    assert.notEqual(suggest(['Telefon', 'Hizmet izni'])[1]!.target, 'consent');
    assert.equal(
        suggest(['Phone', 'WhatsApp ID', 'Marketing consent'])[2]!.target,
        'skip',
    );
});

test('an export is recognised in every language', () => {
    const rows = [
        ...go('exportlabels.go')
            .split('type exportWords')[0]!
            .matchAll(/"(\w\w)": \{([^}]+)\}/g),
    ].map((m) => [m[1]!, JSON.parse(`[${m[2]}]`) as string[]] as const);
    assert.equal(rows.length, 6);
    for (const [lang, headers] of rows)
        assert.deepEqual(
            suggest(headers).map((c) => c.target),
            // prettier-ignore
            ['phone', 'name', 'skip', 'email', 'var1', 'var2', 'var3', 'var4', 'var5', 'tags',
                'skip', 'skip', 'skip', 'skip', 'skip', 'skip', 'skip', 'skip'],
            lang,
        );
});

test('the columns an error report adds are left out', () => {
    const src = go('importreport.go');
    const pairs = [
        ...src
            .slice(src.indexOf('var reportColumns'))
            .matchAll(/"\w\w": \{"([^"]+)", "([^"]+)", "([^"]+)"\}/g),
    ];
    assert.equal(pairs.length, 6);
    for (const [, line, ...last] of pairs)
        for (const reason of last)
            assert.deepEqual(
                suggest([line!, 'Telefon', 'Hata kodu', reason]).map(
                    (c) => c.target,
                ),
                ['skip', 'phone', 'attr', 'skip'],
            );
    // In any other file such a column is one of the user's own.
    assert.equal(suggest(['Telefon', 'Hata'])[1]!.target, 'attr');
    assert.equal(suggest(['Telefon', 'Kaynak'])[1]!.target, 'attr');
});
