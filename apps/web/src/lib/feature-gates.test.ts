import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXTENSION_OF, extensionOf, marketHrefFor } from './feature-gates.ts';

test('EXTENSION_OF mirrors the backend mapping of moved features', () => {
    assert.equal(EXTENSION_OF.public_api, 'public-api');
    assert.equal(EXTENSION_OF.webhooks, 'webhooks');
    assert.equal(EXTENSION_OF.ai_agents, 'ai-agents');
    assert.equal(EXTENSION_OF.mcp_server, 'mcp');
    assert.equal(EXTENSION_OF.ai_assistant, 'ai-assistant');
    // The packs riding on mcp install with it.
    assert.equal(EXTENSION_OF.mcp_insights, 'mcp');
    assert.equal(EXTENSION_OF.mcp_contacts, 'mcp-contacts');
    assert.equal(extensionOf('custom_smtp'), null);
    assert.equal(extensionOf('byo_ai_keys'), null);
});

test('marketHrefFor links a moved feature to its Market page', () => {
    assert.equal(marketHrefFor('public_api'), '/market/public-api');
    assert.equal(marketHrefFor('mcp_market'), '/market/mcp');
    assert.equal(marketHrefFor('custom_domain'), null);
    assert.equal(marketHrefFor(undefined), null);
});
