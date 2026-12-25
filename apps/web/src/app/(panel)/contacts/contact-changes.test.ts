import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    contactChanged,
    contactPatch,
    type ContactValues,
} from './contact-changes.ts';

const opened: ContactValues = {
    phone: '+905321112233',
    name: 'Ayşe',
    email: '',
    var1: '',
    var2: '',
    var3: '',
    var4: '',
    var5: '',
    contact_type: '',
    attributes: { city: 'İzmir', size: 'M' },
    tags: ['vip', 'old'],
    group_ids: ['g1'],
};

test('a form that was not touched changes nothing', () => {
    assert.deepEqual(contactPatch(opened, { ...opened }, opened), {});
});

test('what a colleague saved meanwhile stays', () => {
    const mine: ContactValues = {
        ...opened,
        var1: 'mine',
        attributes: { city: 'Bursa' },
        tags: ['vip', 'new'],
    };
    const now: ContactValues = {
        ...opened,
        contact_type: 'corporate',
        attributes: { city: 'İzmir', size: 'M', colour: 'red' },
        tags: ['vip', 'old', 'theirs'],
        group_ids: ['g1', 'g2'],
    };
    assert.deepEqual(contactPatch(opened, mine, now), {
        var1: 'mine',
        attributes: { city: 'Bursa', colour: 'red' },
        tags: ['vip', 'theirs', 'new'],
    });
});

test('only a real change counts as unsaved', () => {
    assert.equal(
        contactChanged(opened, {
            ...opened,
            attributes: { size: 'M', city: 'İzmir' },
            tags: ['old', 'vip'],
        }),
        false,
    );
    assert.equal(contactChanged(opened, { ...opened, email: 'a@b.co' }), true);
    assert.equal(
        contactChanged(opened, { ...opened, attributes: { city: 'İzmir' } }),
        true,
    );
});
