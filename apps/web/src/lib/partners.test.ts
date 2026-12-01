import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Schemas } from './types.ts';
import { approvalBody, partnerPlans } from './partners.ts';

const plan = (
    key: string,
    active: boolean,
    partner: boolean | undefined,
): Schemas['PlatformPlan'] =>
    ({
        key,
        active,
        features: { partner },
    }) as unknown as Schemas['PlatformPlan'];

test('only active plans with the partner feature can approve', () => {
    const got = partnerPlans([
        plan('provider', true, true),
        plan('old-provider', false, true),
        plan('growth', true, false),
        plan('starter', true, undefined),
    ]);
    assert.deepEqual(
        got.map((p) => p.key),
        ['provider'],
    );
});

const base = {
    planKey: 'provider',
    mode: 'new' as const,
    name: '',
    tenantId: '',
    note: '',
};

test('an approval needs a plan', () => {
    assert.equal(approvalBody({ ...base, planKey: '' }), null);
});

test('a new workspace is named only when a name is given', () => {
    assert.deepEqual(approvalBody(base), {
        plan_key: 'provider',
        workspace: { mode: 'new' },
    });
    assert.deepEqual(
        approvalBody({ ...base, name: '  EasyTrade ', note: ' ok ' }),
        {
            plan_key: 'provider',
            workspace: { mode: 'new', name: 'EasyTrade' },
            note: 'ok',
        },
    );
});

test('an existing workspace must be chosen', () => {
    assert.equal(approvalBody({ ...base, mode: 'existing' }), null);
    assert.deepEqual(
        approvalBody({
            ...base,
            mode: 'existing',
            tenantId: 't1',
            name: 'ignored',
        }),
        {
            plan_key: 'provider',
            workspace: { mode: 'existing', tenant_id: 't1' },
        },
    );
});
