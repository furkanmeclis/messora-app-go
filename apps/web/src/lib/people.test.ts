import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstInitials, initials } from './people.ts';

test('initials take the first and the last word', () => {
    assert.equal(initials('Ada Örnek'), 'AÖ');
    assert.equal(initials('  Jane  van der Sample '), 'JS');
    assert.equal(initials('mert'), 'M');
    assert.equal(initials(''), '?');
});

test('initials never cut an emoji in two', () => {
    assert.equal(firstInitials('🙂 Ayşe Yılmaz'), 'AY');
    assert.equal(firstInitials('Ayşe 🌸'), 'A');
    assert.equal(firstInitials('🙂 🌸'), '🙂');
    assert.equal(firstInitials('(ilker) öz'), 'İÖ');
    assert.equal(firstInitials(' '), '?');
    assert.equal(initials('🙂 Ada Örnek 🌸'), 'AÖ');
    for (const s of ['🙂', '👨‍👩‍👧 x', '🇹🇷'])
        // Half a character becomes U+FFFD on its way to the browser.
        assert.ok(
            !new TextDecoder()
                .decode(new TextEncoder().encode(firstInitials(s)))
                .includes('\uFFFD'),
        );
});
