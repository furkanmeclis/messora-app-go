import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Schemas } from './types.ts';
import { applicationsPath, approvalBody, partnerPlans } from './partners.ts';

const plan = (
    key: string,
    active: boolean,
    partner: boolean | undefined,
    publicApi = true,
): Schemas['PlatformPlan'] =>
    ({
        key,
        active,
        features: { partner, public_api: publicApi },
    }) as unknown as Schemas['PlatformPlan'];

test('only active plans with the partner feature and the public API can approve', () => {
    const got = partnerPlans([
        plan('provider', true, true),
        plan('old-provider', false, true),
        plan('growth', true, false),
        plan('starter', true, undefined),
        plan('no-api', true, true, false),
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

test('old links to the applications go to their page', () => {
    assert.equal(applicationsPath({}), null);
    assert.equal(applicationsPath({ q: 'acme' }), null);
    assert.equal(
        applicationsPath({ id: 'a1', status: '' }),
        '/providers/applications?id=a1',
    );
    assert.equal(
        applicationsPath({ status: 'pending', q: 'a b', page: '2' }),
        '/providers/applications?status=pending&q=a+b',
    );
});
