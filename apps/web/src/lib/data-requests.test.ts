import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    allAccepted,
    DATA_REQUEST_STATUSES,
    declarationText,
    isOpen,
    requestableKinds,
    statusTone,
} from './data-requests.ts';

test('every status has a tone and only waiting or working ones are open', () => {
    for (const s of DATA_REQUEST_STATUSES) {
        assert.ok(statusTone(s));
        assert.equal(
            isOpen(s),
            ['waiting', 'active'].includes(statusTone(s)),
            s,
        );
    }
    assert.equal(statusTone('ready'), 'done');
    assert.equal(statusTone('rejected'), 'bad');
});

test('declarations are all required and shown in the screen language', () => {
    const d = [
        { key: 'a', text_tr: 'A tr', text_en: 'A en' },
        { key: 'b', text_tr: 'B tr', text_en: 'B en' },
    ];
    assert.equal(allAccepted(d, new Set(['a'])), false);
    assert.equal(allAccepted(d, new Set(['a', 'b'])), true);
    assert.equal(allAccepted([], new Set()), false);
    assert.equal(declarationText(d[0]!, 'tr'), 'A tr');
    assert.equal(declarationText(d[0]!, 'en'), 'A en');
});

test('one open request per kind', () => {
    assert.deepEqual(
        requestableKinds([
            { kind: 'export', status: 'ready' },
            { kind: 'delete', status: 'cooling_off' },
        ]),
        ['export', 'anonymize'],
    );
});
