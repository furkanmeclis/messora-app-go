import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// Everything the product itself does for a team or answers a customer is
// called Ora, in all six languages. The general word for AI is left where
// something else is meant: other companies' AI apps and tools, the model's
// provider, what the law wants said ("this is an AI"), a Market extension by
// its name and ClickFix's own AI.
const LOCALES = ['tr', 'en', 'de', 'fr', 'es', 'it'] as const;
const OLD =
    /\bai[- ]assistant|(\bai|yapay zek[aâ]) asistan|ki-assistent|assistant (d.)?ia\b|asistente (de )?ia\b|assistente (di )?ia\b/i;
const GENERAL: Record<(typeof LOCALES)[number], RegExp> = {
    tr: /[Yy]apay zek|\bAI\b/,
    en: /\bAI\b|[Aa]rtificial intelligence/,
    de: /\bKI\b|\bAI\b|[Kk]ünstliche Intelligenz/,
    fr: /\bIA\b|\bAI\b|[Ii]ntelligence artificielle/,
    es: /\bIA\b|\bAI\b|[Ii]nteligencia artificial/,
    it: /\bIA\b|\bAI\b|[Ii]ntelligenza artificiale/,
};
const MARKET: Record<(typeof LOCALES)[number], string> = {
    tr: "Ora – Messora'nın AI asistanı",
    en: 'Ora – Messora’s AI assistant',
    de: 'Ora – der KI-Assistent von Messora',
    fr: 'Ora – l’assistant IA de Messora',
    es: 'Ora – el asistente de IA de Messora',
    it: 'Ora – l’assistente IA di Messora',
};

/** Texts that may use the general word, by the start of their key. */
const MAY_SAY_AI = [
    // Other companies' AI apps, and keys of one's own at a provider.
    'admin.plans.featureHints.mcp_server',
    'company.tools.ownKeys',
    'gates.mcp_server.',
    'mcp.',
    'plans.ai.ownLocked',
    'plans.features.byo_ai_keys.',
    'plans.features.mcp_',
    'settings-nav.pages.mcp.',
    // The provider and its model.
    'ai.settings.noticeHint',
    'assistant.errors.',
    'assistant.files.blind',
    'assistant.unavailable.not_configured.',
    'auto-replies.ai.notice',
    'automations.runs.errorCodes.ai_not_configured',
    'errors.AI_',
    'errors.ASSISTANT_NOT_CONFIGURED',
    'routines.why.ASSISTANT_NOT_CONFIGURED',
    // What a customer or an employee must be told.
    'ai.profiles.disclosure',
    'ai.profiles.paceHint',
    'ai.profiles.systemPromptHint',
    'ai.profiles.warnings.disclosure_off',
    'ai.settings.disclosure',
    'answer-reviews.about.scope',
    'answer-reviews.admin.',
    'assistant.args.disclosure',
    // A Market extension, by the name the Market gives it.
    'ai.profiles.locked',
    'inbox.ai.extension.',
    'inbox.ai.reasons.extension_inactive',
    'knowledge.notInstalled',
    // ClickFix's own AI.
    'clickfix.',
    // What people type into the search.
    'search.keywords.',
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
    test(`${locale}: the panel says Ora, not AI`, async () => {
        const left: string[] = [];
        for (const f of readdirSync(dir(locale))) {
            // Texts of the API by their English wording, not by a key.
            if (['index.ts', 'validation.ts', 'api-texts.ts'].includes(f))
                continue;
            const m = (await import(join(dir(locale), f))).default;
            for (const [k, v] of texts(m, f.slice(0, -3)))
                if (GENERAL[locale].test(v) || OLD.test(v)) left.push(k);
        }
        assert.deepEqual(
            left.filter((k) => !MAY_SAY_AI.some((a) => k.startsWith(a))),
            [],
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
