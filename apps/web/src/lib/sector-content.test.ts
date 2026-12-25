import assert from 'node:assert/strict';
import { test } from 'node:test';
import { locales } from '../i18n/config.ts';
import {
    exampleText,
    INDUSTRIES,
    sectorGuide,
    templateDraft,
    variableCount,
} from './sector-guide.ts';

const VARIABLE = /\{\{(\d+)\}\}/g;
const variables = (s: string) => [...s.matchAll(VARIABLE)].map((m) => +m[1]!);

for (const locale of locales) {
    test(`sector guide in ${locale}: complete and accepted by Meta`, () => {
        for (const industry of INDUSTRIES) {
            const guide = sectorGuide(industry, locale);
            const en = sectorGuide(industry, 'en');
            if (industry === 'other') {
                assert.equal(guide.templates.length, 0);
                continue;
            }
            assert.ok(guide.summary?.trim(), industry);
            assert.equal(guide.tips.length, en.tips.length, industry);
            for (const tip of guide.tips)
                assert.ok(tip.title.trim() && tip.body.trim(), industry);
            assert.deepEqual(
                guide.templates.map((t) => t.key),
                en.templates.map((t) => t.key),
            );
            assert.equal(
                new Set(guide.templates.map((t) => t.name)).size,
                guide.templates.length,
            );
            guide.templates.forEach((t, i) => {
                const at = `${industry}.${t.key}`;
                assert.ok(t.title.trim(), at);
                assert.match(t.name, /^[a-z0-9_]{1,512}$/, at);
                // {{1}}, {{2}}… in order, as in English.
                const vars = variables(t.body);
                assert.deepEqual(
                    vars,
                    vars.map((_, n) => n + 1),
                    at,
                );
                assert.deepEqual(vars, variables(en.templates[i]!.body), at);
                // Words before the first, after the last and between two.
                const words = t.body.split(/\{\{\d+\}\}/);
                assert.match(words[0]!, /\p{L}/u, `${at}: starts with one`);
                assert.match(words.at(-1)!, /\p{L}/u, `${at}: ends with one`);
                assert.doesNotMatch(t.body, /\}\}\s*\{\{/, at);
                assert.ok(t.body.length <= 1024, at);
                assert.equal(
                    t.buttons.length,
                    en.templates[i]!.buttons.length,
                    at,
                );
                for (const b of t.buttons)
                    assert.ok(b.trim() && b.length <= 25, `${at}: ${b}`);
                assert.equal(t.samples.length, variableCount(t.body), at);
                assert.ok(
                    t.samples.every((s) => s.trim()),
                    at,
                );
                assert.doesNotMatch(exampleText(t), /[{}]/, at);
                // The only word that opts out in every workspace by default.
                if (t.category === 'MARKETING')
                    assert.match(
                        t.body,
                        locale === 'tr' ? /\bDUR\b/ : /\bSTOP\b/,
                        at,
                    );
                const d = templateDraft(t, industry, locale);
                assert.equal(d.language, locale);
                assert.equal(d.name, t.name);
            });
        }
    });
}

test('no language falls back to the English texts', () => {
    for (const locale of locales.filter((l) => l !== 'en'))
        for (const industry of INDUSTRIES) {
            const guide = sectorGuide(industry, locale);
            const en = sectorGuide(industry, 'en');
            if (guide.summary) assert.notEqual(guide.summary, en.summary);
            guide.templates.forEach((t, i) => {
                assert.notEqual(t.body, en.templates[i]!.body);
                assert.notEqual(t.name, en.templates[i]!.name);
            });
        }
    assert.equal(
        sectorGuide('health', 'pt').summary,
        sectorGuide('health', 'en').summary,
    );
});

test('the samples of the appointment reminder read as a sentence', () => {
    const t = sectorGuide('services', 'tr').templates[0]!;
    assert.equal(
        exampleText(t),
        'Merhaba Ayşe, yarın saat 14:30 için saç kesimi randevunuz bulunuyor. Gelemeyecekseniz lütfen aşağıdan bildirin.',
    );
    const body = templateDraft(t, 'services', 'tr').components[0] as {
        example: { body_text: string[][] };
    };
    assert.deepEqual(body.example.body_text, [['Ayşe', '14:30', 'saç kesimi']]);
});
