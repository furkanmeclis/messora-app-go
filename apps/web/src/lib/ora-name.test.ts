import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// The team's assistant is called Ora in all six languages. "AI assistant" is
// left only where the AI that answers customers is meant, and in the
// Market's name, which says what Ora is.
const LOCALES = ['tr', 'en', 'de', 'fr', 'es', 'it'] as const;
const OLD =
    /\bai[- ]assistant|(\bai|yapay zek[aâ]) asistan|ki-assistent|assistant (d.)?ia\b|asistente (de )?ia\b|assistente (di )?ia\b/i;
const MARKET: Record<(typeof LOCALES)[number], string> = {
    tr: "Ora – Messora'nın AI asistanı",
    en: 'Ora – Messora’s AI assistant',
    de: 'Ora – der KI-Assistent von Messora',
    fr: 'Ora – l’assistant IA de Messora',
    es: 'Ora – el asistente de IA de Messora',
    it: 'Ora – l’assistente IA di Messora',
};

/** Texts about the AI that talks to customers, and search words. */
const CUSTOMER_AI = [
    'ai.settings.disclosure',
    'inbox.ai.activity.handed_to_ai',
    'search.keywords.assistant',
];

function texts(o: unknown, path = ''): [string, string][] {
    if (typeof o === 'string') return [[path, o]];
    if (!o || typeof o !== 'object') return [];
    return Object.entries(o).flatMap(([k, v]) =>
        texts(v, path ? `${path}.${k}` : k),
    );
}

const dir = (l: string) => join(import.meta.dirname, '../i18n/messages', l);
const root = join(import.meta.dirname, '../../../../extensions');

for (const locale of LOCALES) {
    test(`${locale}: the old name is gone, the customers' AI keeps its words`, async () => {
        const left: string[] = [];
        for (const f of readdirSync(dir(locale))) {
            if (f === 'index.ts' || !f.endsWith('.ts')) continue;
            const m = (await import(join(dir(locale), f))).default;
            for (const [k, v] of texts(m, f.slice(0, -3)))
                if (OLD.test(v)) left.push(k);
        }
        const other = left.filter(
            (k) => !CUSTOMER_AI.some((a) => k.startsWith(a)),
        );
        assert.deepEqual(other, []);
        assert.ok(
            left.some((k) => k.startsWith('inbox.')),
            'the handover to an AI profile is not renamed',
        );
    });

    test(`${locale}: the Market's texts say Ora`, () => {
        const own = JSON.parse(
            readFileSync(
                join(root, `ai-assistant/locales/${locale}.json`),
                'utf8',
            ),
        ) as Record<string, string>;
        assert.equal(own.name, MARKET[locale]);
        for (const e of readdirSync(root)) {
            if (e !== 'ai-assistant' && !/^mcp(-|$)/.test(e)) continue;
            for (const f of [
                `locales/${locale}.json`,
                `docs/${locale}/guide.md`,
            ]) {
                const text = readFileSync(join(root, e, f), 'utf8');
                assert.doesNotMatch(
                    text.replaceAll(MARKET[locale], ''),
                    OLD,
                    `${e}/${f}`,
                );
            }
        }
    });
}
