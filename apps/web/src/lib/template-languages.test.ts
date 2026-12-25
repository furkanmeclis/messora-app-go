import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    templateLanguageName,
    templateLanguageOptions,
} from './template-languages.ts';

test('a template language is shown by its name', () => {
    assert.equal(templateLanguageName('tr', 'tr'), 'Türkçe');
    assert.equal(
        templateLanguageName('en_US', 'en'),
        'English (United States)',
    );
    assert.equal(templateLanguageName('not a code', 'tr'), 'not a code');
});

test('a language outside Meta’s list stays selectable', () => {
    const values = templateLanguageOptions('tr', 'xx_YY').map((o) => o.value);
    assert.ok(values.includes('xx_YY') && values.includes('de'));
});
