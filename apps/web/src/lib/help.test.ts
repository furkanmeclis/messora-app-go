import { test } from 'node:test';
import assert from 'node:assert/strict';
import { helpLink } from './help.ts';

test('Messora help center links follow the screen language', () => {
    const base = 'https://messora.tech/help';
    assert.equal(helpLink(base, 'tr'), 'https://messora.tech/help');
    assert.equal(helpLink(base, 'en'), 'https://messora.tech/en/help');
    assert.equal(
        helpLink(base, 'tr', 'campaigns'),
        'https://messora.tech/help/campaigns',
    );
    assert.equal(
        helpLink(base + '/', 'en', 'campaigns'),
        'https://messora.tech/en/help/campaigns',
    );
    assert.equal(
        helpLink('https://messora.tech/en/help', 'tr', 'offers'),
        'https://messora.tech/help/offers',
    );
});

test('another help center is linked as it is, none means no link', () => {
    assert.equal(
        helpLink('https://help.acme.example/', 'en', 'campaigns'),
        'https://help.acme.example',
    );
    assert.equal(helpLink('', 'en', 'campaigns'), '');
});
