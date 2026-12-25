import assert from 'node:assert/strict';
import { test } from 'node:test';
import { failedRows, guessTarget } from './contact-import.ts';

test('column headers in the panel languages are recognised', () => {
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
        ['E-posta', 'email'],
        ['E-Mail', 'email'],
        ['Kampanya izni', 'consent'],
        ['Marketing consent', 'consent'],
        ['E-posta izni', 'consent'],
        ['Etiketler', 'tags'],
        ['var3', 'var3'],
        ['Şehir', 'skip'],
        ['Adres', 'skip'],
        ['Şirket adı', 'skip'],
    ] as const)
        assert.equal(guessTarget(header), want, header);
});

test('the report of failed rows is read with quotes and reasons', () => {
    const csv =
        'line,reason,row\n4,phone number is not valid,"abc | ""X"", Y"\n5,phone number is missing, | Ali\n9,something new,z\n';
    assert.deepEqual(failedRows(csv, 5), [
        { line: '4', reason: 'phoneInvalid', row: 'abc | "X", Y' },
        { line: '5', reason: 'phoneMissing', row: ' | Ali' },
        { line: '9', reason: 'other', row: 'z' },
    ]);
    assert.equal(failedRows(csv, 1).length, 1);
});
