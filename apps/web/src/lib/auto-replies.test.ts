import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { createTranslator } from '../i18n/translate.ts';
import {
    autoReplyReasons,
    canCorrect,
    clampSignals,
    groupPhrases,
    phraseKey,
    signalsOn,
    type AutoReplyDetection,
} from './auto-replies.ts';

// The dictionaries import each other without file extensions.
registerHooks({
    resolve(specifier, context, next) {
        try {
            return next(specifier, context);
        } catch (err) {
            if (!specifier.startsWith('.')) throw err;
            return next(`${specifier}.ts`, context);
        }
    },
});
const { en } = await import('../i18n/messages/en/index.ts');

const detection: AutoReplyDetection = {
    timing: { enabled: true, min_seconds: 0, max_seconds: 5 },
    phrases: { enabled: true, list: [] },
    repeated: false,
    not_read: true,
    min_signals: 3,
};

test('never more agreeing signals than are on', () => {
    assert.equal(signalsOn(detection), 3);
    assert.equal(clampSignals(detection), detection);
    assert.equal(
        clampSignals({ ...detection, not_read: false }).min_signals,
        2,
    );
});

test('phrases: own ones apart, removed ones can come back', () => {
    const ready = [
        { language: 'en', phrases: ["We'll get back to you", 'we are away'] },
        { language: 'fr', phrases: ['réponse automatique'] },
    ];
    const g = groupPhrases(
        ['We are away', 'Reponse  automatique!', 'BRB'],
        [...ready],
    );
    assert.deepEqual(g.own, ['BRB']);
    assert.deepEqual(g.groups[0]!.phrases, ['we are away']);
    assert.deepEqual(g.groups[0]!.missing, ["We'll get back to you"]);
    assert.deepEqual(g.groups[1]!.missing, []);
    assert.equal(
        phraseKey('  Çalışma, SAATLERİ '),
        phraseKey('calisma saatleri'),
    );
});

test('reasons: signals, the AI and a person', () => {
    const t = createTranslator(en, 'en');
    const base = {
        automatic: true,
        pending: false,
        signals: ['timing', 'phrase'] as ('timing' | 'phrase')[],
        phrase: 'we are away',
        delay_seconds: 0,
    };
    assert.deepEqual(autoReplyReasons({ ...base, decided_by: 'signals' }, t), [
        'It came 0 s after your message was delivered',
        'It contains “we are away”',
    ]);
    assert.equal(autoReplyReasons({ ...base, decided_by: 'ai' }, t).length, 3);
    assert.equal(
        autoReplyReasons({ ...base, decided_by: 'same_text' }, t).length,
        1,
    );
});

test('only a plain customer text can be corrected', () => {
    const m = {
        direction: 'inbound',
        type: 'text',
        body: 'Hello',
        reply_to_wamid: null,
        revoked_at: null,
    } as unknown as Parameters<typeof canCorrect>[0];
    assert.ok(canCorrect(m));
    assert.ok(!canCorrect({ ...m, direction: 'outbound' }));
    assert.ok(!canCorrect({ ...m, type: 'button' }));
    assert.ok(!canCorrect({ ...m, body: '' }));
    assert.ok(!canCorrect({ ...m, reply_to_wamid: 'wamid.x' }));
});
