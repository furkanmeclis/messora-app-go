import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvCell, csvName, parseCsv, toCsv } from './csv.ts';

test('cells are quoted only when needed', () => {
    assert.equal(csvCell('plain'), 'plain');
    assert.equal(csvCell('a,b'), '"a,b"');
    assert.equal(csvCell('say "hi"'), '"say ""hi"""');
    assert.equal(csvCell('two\nlines'), '"two\nlines"');
    assert.equal(csvCell(null), '');
    assert.equal(csvCell(undefined), '');
    assert.equal(csvCell(12.5), '12.5');
    assert.equal(csvCell(false), 'false');
});

test('formula-looking cells are defused, negative numbers are not', () => {
    assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
    assert.equal(csvCell('+90 555'), "'+90 555");
    assert.equal(csvCell('@sum'), "'@sum");
    assert.equal(csvCell('-12'), '-12');
    assert.equal(csvCell('-1,5'), '"-1,5"');
});

test('a document has a BOM, a header and CRLF lines', () => {
    const out = toCsv(['Ad', 'Şehir'], [['Ayşe', 'İstanbul']]);
    assert.ok(out.startsWith('﻿'));
    assert.equal(out, '﻿Ad,Şehir\r\nAyşe,İstanbul\r\n');
});

test('file names carry the date', () => {
    assert.equal(
        csvName('companies', new Date('2026-11-29T10:00:00Z')),
        'companies-2026-11-29.csv',
    );
});

test('parseCsv reads quoted cells and leaves out an unfinished row', () => {
    assert.deepEqual(
        parseCsv('\uFEFFSatır;Ad;Hata\r\n6;"Ay;şe\n""K""";numara yok\n7;x;yar'),
        [
            ['Satır', 'Ad', 'Hata'],
            ['6', 'Ay;şe\n"K"', 'numara yok'],
        ],
    );
});
