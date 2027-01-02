import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { AssistantPart } from './assistant.ts';
import {
    decidedLine,
    decideKey,
    decideLook,
    decisionOf,
    FINAL_TOOLS,
} from './assistant-approval.ts';

registerHooks({
    resolve(specifier, context, next) {
        try {
            return next(specifier, context);
        } catch (err) {
            if (!specifier.startsWith('.')) throw err;
            try {
                return next(`${specifier}.ts`, context);
            } catch {
                return next(`${specifier}/index.ts`, context);
            }
        }
    },
});
const { dictionaries } = await import('../i18n/messages/index.ts');
const { createTranslator } = await import('../i18n/translate.ts');
const words = (l: 'tr' | 'en') => createTranslator(dictionaries[l], l);
const part = (more: Partial<AssistantPart>): AssistantPart => ({
    type: 'tool',
    id: 'c1',
    state: 'pending',
    write: true,
    ...more,
});

test('the card asks the thing itself and its button names the action', () => {
    const t = words('tr');
    const d = decisionOf(
        t,
        part({ name: 'create_contact', subject: 'Ayşe Örnek' }),
    );
    assert.equal(d.title, 'Ayşe Örnek kişilere eklensin mi?');
    assert.equal(d.approve, 'Onayla ve ekle');
    assert.equal(
        d.effect,
        '1 yeni kişi eklenir. Kişiye mesaj gönderilmez. Denetim kaydına yazılır.',
    );
    assert.equal(d.final, false);
});

test('a campaign is final, and says when it starts at once', () => {
    const t = words('tr');
    const at = { scheduled_at: '2027-01-03T07:00:00Z' };
    const campaign = part({ name: 'schedule_campaign', subject: 'Yeni yıl' });
    const later = decisionOf(t, { ...campaign, args: at });
    assert.equal(later.approve, 'Onayla ve zamanla');
    assert.ok(later.final);
    assert.match(later.effect, /^Gönderilen mesajlar geri alınamaz\./);
    assert.equal(decisionOf(t, campaign).approve, 'Onayla ve gönder');
});

test('a change without a name, and a check, still say what they are', () => {
    const t = words('en');
    assert.equal(
        decisionOf(t, part({ name: 'tag_contacts' })).title,
        'Tag or untag contacts?',
    );
    const check = decisionOf(
        t,
        part({ name: 'forecast_campaign', write: false }),
    );
    assert.equal(check.effect, 'This checks something and changes nothing.');
});

test('a decided change is one line', () => {
    const t = words('tr');
    const c = part({ name: 'create_contact', subject: 'Ayşe Örnek' });
    assert.equal(
        decidedLine(t, { ...c, state: 'done' }),
        'Ayşe Örnek kişilere eklendi',
    );
    assert.equal(
        decidedLine(t, { ...c, state: 'denied' }),
        'Ayşe Örnek kişilere eklenmedi',
    );
});

test('every final tool is a tool, and is in the list of the docs', () => {
    const docs = readFileSync(
        new URL('../../../../docs/ASSISTANT.md', import.meta.url),
        'utf8',
    );
    const list = docs.slice(docs.indexOf('## What cannot be undone'));
    for (const name of FINAL_TOOLS)
        assert.ok(list.includes(`\`${name}\``), name);
    assert.equal(decideLook('create_tag').icon, 'tag');
});

test('the shortcuts take one modifier and no held key', () => {
    const key = (more: object) => ({
        key: 'Enter',
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        ...more,
    });
    assert.equal(decideKey(key({ metaKey: true })), 'yes');
    assert.equal(decideKey(key({ ctrlKey: true, key: 'Backspace' })), 'no');
    for (const no of [
        {},
        { metaKey: true, ctrlKey: true },
        { metaKey: true, shiftKey: true },
        { metaKey: true, repeat: true },
        { metaKey: true, isComposing: true },
        { metaKey: true, key: 'a' },
    ])
        assert.equal(decideKey(key(no)), null);
});
