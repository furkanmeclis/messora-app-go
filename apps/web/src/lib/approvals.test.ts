import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scopeExtension, templateSubmitOutcome } from './approvals.ts';

test('202 means the template waits for approval', () => {
    assert.equal(
        templateSubmitOutcome(202, { id: 'a', status: 'pending' }),
        'awaiting_approval',
    );
});

test('201 and 200 are submitted', () => {
    assert.equal(templateSubmitOutcome(201, { id: 't' }), 'submitted');
    assert.equal(templateSubmitOutcome(200, { id: 't' }), 'submitted');
});

test('an approval request body without the status code still waits', () => {
    assert.equal(
        templateSubmitOutcome(undefined, { action_type: 'template.create' }),
        'awaiting_approval',
    );
});

test('scopes of the departments extensions name their extension', () => {
    assert.equal(scopeExtension('departments.read'), 'departments');
    assert.equal(scopeExtension('conversations.transfer'), 'departments');
    assert.equal(scopeExtension('tickets.manage'), 'departments-tickets');
    assert.equal(scopeExtension('sla.read'), 'departments-sla');
    assert.equal(scopeExtension('conversations.read'), null);
});
