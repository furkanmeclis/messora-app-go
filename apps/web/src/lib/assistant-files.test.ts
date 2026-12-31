import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    fileBadge,
    fileKind,
    pastedName,
    problemOf,
    working,
} from './assistant-files.ts';

test('a file is drawn by its type, or by its name', () => {
    assert.equal(fileKind('image/png', 'x.pdf'), 'image');
    assert.equal(fileKind('', 'Fiyat Listesi.XLSX'), 'sheet');
    assert.equal(fileKind('text/csv'), 'sheet');
    assert.equal(fileKind('application/pdf'), 'pdf');
    assert.equal(fileKind('', 'sözleşme.docx'), 'doc');
    assert.equal(fileKind('text/plain', 'not'), 'text');
    assert.equal(fileBadge('', 'liste.xlsx'), 'XLSX');
    assert.equal(fileBadge('application/pdf', 'rapor'), 'PDF');
});

test('a pasted picture gets a name of its own', () => {
    const at = new Date('2026-03-05T10:20:30Z');
    assert.equal(
        pastedName('image.png', 'image/png', at),
        'image-2026-03-05-10-20-30.png',
    );
    assert.equal(
        pastedName('', 'image/jpeg', at),
        'image-2026-03-05-10-20-30.jpg',
    );
    assert.equal(pastedName('liste.csv', 'text/csv', at), 'liste.csv');
});

test('an unknown problem still has words', () => {
    assert.equal(problemOf('password'), 'password');
    assert.equal(problemOf('new_code'), 'internal');
    assert.equal(problemOf(undefined), 'internal');
    assert.equal(working('preparing'), true);
    assert.equal(working('expired'), false);
});
