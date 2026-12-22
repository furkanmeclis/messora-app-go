import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiTexts } from './api-texts.ts';
import { AUDIT_ACTION_CODES, auditAction } from './audit-actions.ts';
import { locales } from './config.ts';
import { validationMessages } from './messages/tr/validation.ts';
import { storedError, storedErrors } from './stored-errors.ts';
import { validationMessage } from './validation.ts';

const placeholders = (s: string) =>
    [...new Set(s.match(/(?<!\{)\{\d\}(?!\})/g) ?? [])].sort().join();

for (const locale of locales.filter((l) => l !== 'en' && l !== 'tr')) {
    const texts = apiTexts[locale]!;

    test(`${locale}: every API text Turkish has is translated`, () => {
        assert.deepEqual(
            Object.keys(validationMessages).filter(
                (k) => !texts.validation[k]?.trim(),
            ),
            [],
        );
        assert.deepEqual(
            Object.keys(storedErrors).filter((k) => !texts.stored[k]?.trim()),
            [],
        );
        // Placeholders ({1}, {2} …) are the ones the Turkish text fills.
        assert.deepEqual(
            Object.entries(validationMessages)
                .filter(
                    ([k, tr]) =>
                        placeholders(tr) !== placeholders(texts.validation[k]!),
                )
                .map(([k]) => k),
            [],
        );
    });

    test(`${locale}: every audit action is translated`, () => {
        assert.deepEqual(
            AUDIT_ACTION_CODES.filter((c) => !texts.audit[c]?.trim()),
            [],
        );
    });

    test(`${locale}: API texts are shown in the language`, () => {
        const name = validationMessage(locale, 'Name is required.');
        assert.notEqual(name, 'Name is required.');
        assert.notEqual(name, 'Ad zorunludur.');
        assert.equal(name, texts.validation['Name is required.']);
        // Go format strings fill their values in.
        assert.ok(
            validationMessage(
                locale,
                'The file is larger than 25 MB.',
            ).includes('25'),
        );
        // The schema's own wording, and unknown texts stay as the API wrote them.
        assert.equal(
            validationMessage(locale, 'minimum string length is 1'),
            texts.schema['minimum string length is 1'],
        );
        assert.equal(
            validationMessage(locale, 'Something new.'),
            'Something new.',
        );
        assert.equal(
            storedError(locale, 'The receiver answered 410 Gone.'),
            texts.stored['The receiver answered 410 Gone.'],
        );
        assert.equal(
            auditAction(locale, 'user.login'),
            texts.audit['user.login'],
        );
        assert.notEqual(auditAction(locale, 'user.login'), 'Signed in');
        assert.equal(auditAction(locale, 'user.unknown'), undefined);
    });
}
