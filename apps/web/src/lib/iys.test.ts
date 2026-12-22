import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locales } from '../i18n/config.ts';
import {
    GATE_TEXT_VERSION,
    gateChoices,
    gateText,
    iysExtensionActive,
    evidenceHref,
    mergeKeywords,
    needsGate,
    overdue,
} from './iys.ts';

const base = {
    required: true,
    extension_active: false,
    in_scope: 10,
    unconsented: 4,
    ret: 0,
    unknown: 0,
    unavailable: 0,
    suggested: true,
    text_version: GATE_TEXT_VERSION,
};

test('the gate offers exactly two choices, never a third', () => {
    assert.deepEqual(gateChoices(base), ['install', 'consented_only']);
    assert.deepEqual(gateChoices({ ...base, required: false }), []);
    assert.deepEqual(gateChoices({ ...base, extension_active: true }), []);
    assert.deepEqual(gateChoices(undefined), []);
});

test('the gate shows only while unconsented +90 numbers would block', () => {
    assert.equal(needsGate(base, false), true);
    assert.equal(needsGate(base, true), false);
    assert.equal(needsGate({ ...base, unconsented: 0 }, false), false);
    assert.equal(needsGate({ ...base, required: false }, false), false);
});

test('the gate text exists in every language for the current version', () => {
    for (const l of locales) {
        const g = gateText(l, { inScope: 10, unconsented: 4 });
        assert.ok(g.title && g.body && g.install && g.consentedOnly, l);
        assert.ok(g.body.includes('4'), `${l}: count not filled`);
        assert.ok(g.responsibility, l);
    }
    assert.notEqual(
        gateText('de', { inScope: 1, unconsented: 1 }).title,
        gateText('en', { inScope: 1, unconsented: 1 }).title,
    );
});

test('the extension is active only when its state says so', () => {
    assert.equal(
        iysExtensionActive({ state: 'active', configured: true }),
        true,
    );
    assert.equal(
        iysExtensionActive({ state: 'not_installed', configured: false }),
        false,
    );
    assert.equal(iysExtensionActive(undefined), false);
});

test('suggested phrases are added once, case aside', () => {
    assert.deepEqual(mergeKeywords(['ret', 'STOP'], ['RET', 'iptal']), [
        'ret',
        'STOP',
        'iptal',
    ]);
    assert.equal(
        mergeKeywords(
            Array.from({ length: 50 }, (_, i) => `w${i}`),
            ['RET'],
        ).length,
        50,
    );
});

test('a report is overdue only while it waits past its deadline', () => {
    const now = new Date('2026-12-22T12:00:00Z');
    const past = '2026-12-21T12:00:00Z';
    assert.equal(
        overdue({ due_at: past, state: 'awaiting_approval' }, now),
        true,
    );
    assert.equal(overdue({ due_at: past, state: 'sent' }, now), false);
    assert.equal(
        overdue({ due_at: '2026-12-23T12:00:00Z', state: 'queued' }, now),
        false,
    );
});

test('the evidence address carries only the dates', () => {
    assert.equal(
        evidenceHref('2026-01-01', '2026-12-31'),
        '/bff/iys/evidence?from=2026-01-01&to=2026-12-31',
    );
});
