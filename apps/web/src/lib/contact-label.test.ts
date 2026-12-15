import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contactAddress, contactLabel } from './contact-label.ts';

const t = (key: string) => key;

test('a contact is named by the first thing WhatsApp or the team gave', () => {
    const c = {
        name: 'Ayşe',
        profile_name: 'ayse',
        phone: '+905551112233',
        wa_username: 'ayse.d',
    };
    assert.equal(contactLabel(t, c), 'Ayşe');
    assert.equal(contactLabel(t, { ...c, name: '' }), 'ayse');
    assert.equal(
        contactLabel(t, { ...c, name: '', profile_name: '' }),
        '+905551112233',
    );
    assert.equal(
        contactLabel(t, { phone: '', wa_username: 'ayse.d' }),
        '@ayse.d',
    );
    assert.equal(contactLabel(t, { phone: '' }), 'contacts.whatsappUser');
});

test('the username stands in for a missing phone only', () => {
    assert.equal(
        contactAddress({ phone: '+905551112233', wa_username: 'ayse' }),
        '+905551112233',
    );
    assert.equal(contactAddress({ phone: '', wa_username: 'ayse' }), '@ayse');
    assert.equal(contactAddress({ phone: '' }), '');
});
