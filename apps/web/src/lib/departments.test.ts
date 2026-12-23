import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    businessHoursValid,
    canFinish,
    moveMethod,
    suggestCode,
    type WizardDepartment,
    type WizardState,
} from './departments.ts';

test('suggestCode folds Turkish letters and spaces', () => {
    assert.equal(suggestCode('Satış Ekibi'), 'satis-ekibi');
    assert.equal(suggestCode('Müşteri Hizmetleri'), 'musteri-hizmetleri');
    assert.equal(suggestCode('  İade & Değişim!! '), 'iade-degisim');
    assert.equal(suggestCode('Çağrı_Merkezi 2'), 'cagri_merkezi-2');
    assert.equal(suggestCode('x'.repeat(40)).length, 32);
    assert.equal(suggestCode('!!!'), '');
});

const sales: WizardDepartment = {
    key: 'a',
    name: 'Satış',
    code: 'sales',
    leads: ['u1'],
    members: [],
};
const support: WizardDepartment = {
    key: 'b',
    name: 'Destek',
    code: 'support',
    leads: ['u2'],
    members: ['u3'],
};
const base: WizardState = { departments: [sales, support], defaultKey: 'a' };

test('canFinish needs a department, a default and a lead in each', () => {
    assert.equal(canFinish(base), true);
    assert.equal(canFinish({ ...base, defaultKey: null }), false);
    assert.equal(canFinish({ ...base, defaultKey: 'zz' }), false);
    assert.equal(canFinish({ departments: [], defaultKey: null }), false);
    assert.equal(
        canFinish({
            ...base,
            departments: [sales, { ...support, leads: [] }],
        }),
        false,
    );
    assert.equal(
        canFinish({
            ...base,
            departments: [{ ...sales, code: '' }, support],
        }),
        false,
    );
});

test('businessHoursValid mirrors the server rules', () => {
    assert.equal(businessHoursValid(null), null);
    assert.equal(businessHoursValid({}), null);
    assert.equal(
        businessHoursValid({ mon: [{ start: '09:00', end: '18:00' }] }),
        null,
    );
    assert.equal(
        businessHoursValid({ mon: [{ start: '18:00', end: '09:00' }] }),
        'endBeforeStart',
    );
    assert.equal(
        businessHoursValid({ mon: [{ start: '09:00', end: '09:00' }] }),
        'endBeforeStart',
    );
    assert.equal(
        businessHoursValid({
            mon: [
                { start: '08:00', end: '09:00' },
                { start: '10:00', end: '11:00' },
                { start: '12:00', end: '13:00' },
                { start: '14:00', end: '15:00' },
            ],
        }),
        'tooManySpans',
    );
    assert.equal(
        businessHoursValid({
            tue: [
                { start: '09:00', end: '12:00' },
                { start: '11:00', end: '14:00' },
            ],
        }),
        'overlap',
    );
    assert.equal(
        businessHoursValid({ wed: [{ start: '9:00', end: '18:00' }] }),
        'badTime',
    );
    assert.equal(
        businessHoursValid({ wed: [{ start: '00:00', end: '24:00' }] }),
        null,
    );
});

test('moveMethod reorders the routing chain', () => {
    const chain = ['number', 'tag', 'ai', 'external'] as const;
    assert.deepEqual(moveMethod([...chain], 2, -1), [
        'number',
        'ai',
        'tag',
        'external',
    ]);
    assert.deepEqual(moveMethod([...chain], 0, -1), [...chain]);
    assert.deepEqual(moveMethod([...chain], 3, 1), [...chain]);
});
