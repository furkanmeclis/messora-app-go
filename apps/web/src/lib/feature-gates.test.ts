import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    extensionActive,
    extensionShown,
    EXTENSION_OF,
    extensionOf,
    lockFor,
    marketHref,
    marketHrefFor,
    plansWith,
    featureStanding,
} from './feature-gates.ts';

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
});

test('marketHrefFor links a moved feature to its Market page', () => {
    assert.equal(marketHrefFor('public_api'), '/market/public-api');
    assert.equal(marketHrefFor('mcp_market'), '/market/mcp');
    assert.equal(marketHrefFor('custom_domain'), null);
    assert.equal(marketHrefFor(undefined), null);
});

test('lockFor sends a moved feature to the Market by its state', () => {
    const at = (state?: string) =>
        lockFor('public_api', state ? { 'public-api': state } : undefined);
    assert.deepEqual(at('not_installed'), {
        market: true,
        href: '/market/public-api',
        label: 'gates.market.install',
        text: 'gates.market.not_installed',
    });
    assert.deepEqual(at('not_entitled'), {
        market: true,
        href: '/market/public-api',
        label: 'gates.market.get',
        text: 'gates.market.not_entitled',
    });
    assert.equal(at('paused').label, 'gates.market.resume');
    assert.equal(at('paused').text, 'gates.market.paused');
    assert.equal(at('requires_inactive').label, 'gates.market.open');
    assert.equal(
        at('requires_inactive').text,
        'gates.market.requires_inactive',
    );
    // No states known (an older API): installing is the likely step.
    assert.equal(at().text, 'gates.market.not_installed');
    // Active yet locked (an override took it away) or unknown: not given.
    assert.equal(at('active').text, 'gates.market.not_entitled');
    assert.equal(at('constructor').text, 'gates.market.not_entitled');
    // The MCP server lives in the mcp extension.
    assert.equal(lockFor('mcp_server', { mcp: 'paused' }).href, '/market/mcp');
});

test('lockFor does not say "install" for a feature the plan lacks', () => {
    assert.equal(
        lockFor('mcp_server', {}, false).text,
        'gates.market.not_entitled',
    );
    assert.equal(
        lockFor('mcp_server', {}, true).text,
        'gates.market.not_installed',
    );
});

test('lockFor keeps the plan page for features that stay in plans', () => {
    for (const f of ['custom_smtp', 'custom_domain'] as const)
        assert.deepEqual(lockFor(f, { 'public-api': 'paused' }), {
            market: false,
            href: '/settings/plan',
            label: 'gates.upgrade',
            text: 'gates.existing',
        });
    assert.equal(marketHref('ai-agents'), '/market/ai-agents');
});

test("plansWith never lists the workspace's own plan", () => {
    const plans = [
        {
            key: 'growth',
            name_tr: 'Büyüme',
            name_en: 'Growth',
            current: true,
            features: { public_api: true },
        },
        {
            key: 'pro',
            name_tr: 'Pro',
            name_en: 'Pro',
            current: false,
            features: { public_api: true },
        },
    ];
    assert.deepEqual(
        plansWith(plans, 'public_api', 'en').map((p) => p.key),
        ['pro'],
    );
});

test('an extension page shows while installed; a step works while active', () => {
    assert.equal(
        extensionShown(undefined, { webhooks: 'not_installed' }),
        true,
    );
    assert.equal(extensionShown('webhooks', undefined), true);
    assert.equal(extensionShown('webhooks', { webhooks: 'active' }), true);
    assert.equal(extensionShown('webhooks', { webhooks: 'paused' }), true);
    assert.equal(
        extensionShown('webhooks', { webhooks: 'requires_inactive' }),
        true,
    );
    assert.equal(
        extensionShown('webhooks', { webhooks: 'not_installed' }),
        false,
    );
    assert.equal(
        extensionShown('webhooks', { webhooks: 'not_entitled' }),
        true,
    );
    assert.equal(extensionShown('webhooks', {}), false);
    assert.equal(extensionActive('ai-agents', undefined), true);
    assert.equal(extensionActive('ai-agents', { 'ai-agents': 'active' }), true);
    assert.equal(
        extensionActive('ai-agents', { 'ai-agents': 'paused' }),
        false,
    );
});

test('a feature the plan includes is not "off" before its extension is installed', () => {
    const plan = { public_api: true, webhooks: false, custom_smtp: true };
    const st = { 'public-api': 'not_installed' };
    assert.equal(featureStanding('public_api', true, plan, st), 'on');
    assert.equal(featureStanding('public_api', false, plan, st), 'available');
    assert.equal(featureStanding('webhooks', false, plan, st), 'off');
    assert.equal(
        featureStanding('public_api', false, plan, {
            'public-api': 'not_entitled',
        }),
        'off',
    );
    // Not a Market extension: the switch is the whole answer.
    assert.equal(featureStanding('custom_smtp', false, plan, st), 'off');
    assert.equal(featureStanding('public_api', false), 'off');
});
