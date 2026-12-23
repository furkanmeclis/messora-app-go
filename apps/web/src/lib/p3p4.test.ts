import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    learnMoreUrl,
    lockOf,
    locksFor,
    MODULE_FEATURE,
    plansWith,
} from './feature-gates.ts';
import {
    activeSettingsItem,
    legacySettingsRedirect,
    SETTINGS_ITEMS,
    settingsNavFor,
} from './settings-nav.ts';
import { startIndex, whatsappMethods, wizardSteps } from './wizard-steps.ts';
import {
    defaultSelection,
    INDUSTRIES,
    isIndustry,
    sectorGuide,
    solutionPath,
    templateDraft,
    variableCount,
} from './sector-guide.ts';

const ALL = [
    'settings.read',
    'users.manage',
    'channels.read',
    'channels.manage',
    'ai.read',
    'api_keys.manage',
    'webhooks.manage',
    'audit.read',
];
const plan = (features: string[]) => ({
    permissions: ALL,
    tenant: { plan: { features } },
});

test('feature→module mapping locks what the plan lacks', () => {
    const starter = plan([]);
    assert.equal(lockOf(starter, 'api-keys'), 'public_api');
    assert.equal(lockOf(starter, 'webhooks'), 'webhooks');
    assert.equal(lockOf(starter, 'ai-profiles'), 'ai_agents');
    assert.equal(lockOf(starter, 'inbox'), null);
    const growth = plan(['public_api', 'webhooks', 'ai_agents']);
    assert.deepEqual(
        locksFor(growth, ['api-keys', 'webhooks', 'ai-profiles', 'mcp']),
        {
            mcp: 'mcp_server',
        },
    );
    // Without plan information nothing is locked (the API decides).
    assert.deepEqual(
        locksFor({ tenant: null }, Object.keys(MODULE_FEATURE)),
        {},
    );
});

test('plans that include a feature, in catalogue order and language', () => {
    const plans = [
        {
            key: 'enterprise',
            name_tr: 'Kurumsal',
            name_en: 'Enterprise',
            sort_order: 3,
            features: { custom_smtp: true, webhooks: true },
        },
        {
            key: 'starter',
            name_tr: 'Başlangıç',
            name_en: 'Starter',
            sort_order: 1,
            features: { webhooks: false },
        },
        {
            key: 'growth',
            name_tr: 'Büyüme',
            name_en: 'Growth',
            sort_order: 2,
            features: { webhooks: true },
        },
    ];
    assert.deepEqual(
        plansWith(plans, 'webhooks', 'tr').map((p) => p.name),
        ['Büyüme', 'Kurumsal'],
    );
    assert.deepEqual(
        plansWith(plans, 'custom_smtp', 'en').map((p) => p.key),
        ['enterprise'],
    );
    assert.deepEqual(plansWith(plans, 'mcp_server', 'en'), []);
    assert.match(
        learnMoreUrl('webhooks', 'en'),
        /^https:\/\/messora\.tech\/en\/features\/[a-z-]+$/,
    );
    assert.match(
        learnMoreUrl('ai_agents', 'tr'),
        /^https:\/\/messora\.tech\/features\/ai-agents$/,
    );
});

test('settings rail: permissions, locks and hidden packs', () => {
    const starter = settingsNavFor(plan([]));
    const ids = starter.flatMap((g) => g.items.map((i) => i.id));
    // The e-mail server page exists only for plans with custom_smtp.
    assert.ok(!ids.includes('email'));
    const dev = starter.find((g) => g.group === 'integrations')!;
    assert.equal(
        dev.items.find((i) => i.id === 'webhooks')?.locked,
        'webhooks',
    );
    const ent = settingsNavFor(
        plan([
            'custom_smtp',
            'public_api',
            'webhooks',
            'ai_agents',
            'mcp_server',
        ]),
    );
    const entIds = ent.flatMap((g) => g.items.map((i) => i.id));
    assert.ok(entIds.includes('email'));
    assert.ok(ent.every((g) => g.items.every((i) => !i.locked)));
    // An agent without settings permissions sees only Connected apps.
    const agent = settingsNavFor({ permissions: [] });
    assert.deepEqual(
        agent.map((g) => g.group),
        ['integrations'],
    );
});

test('settings paths are English and the active item is the most specific', () => {
    for (const i of SETTINGS_ITEMS) assert.match(i.href, /^\/[a-z0-9/-]*$/);
    assert.equal(activeSettingsItem('/settings')?.id, 'general');
    assert.equal(activeSettingsItem('/settings/ai')?.id, 'ai-settings');
    assert.equal(activeSettingsItem('/settings/ai/usage')?.id, 'ai-usage');
    assert.equal(activeSettingsItem('/settings/webhooks')?.id, 'webhooks');
    assert.equal(
        activeSettingsItem('/settings/quiet-hours')?.id,
        'quiet-hours',
    );
    assert.equal(activeSettingsItem('/settings/unknown'), undefined);
});

test('old addresses redirect under /settings', () => {
    assert.equal(legacySettingsRedirect('/users'), '/settings/team');
    assert.equal(legacySettingsRedirect('/users/'), '/settings/team');
    assert.equal(legacySettingsRedirect('/api-keys'), '/settings/api-keys');
    assert.equal(legacySettingsRedirect('/audit'), '/settings/audit-log');
    assert.equal(
        legacySettingsRedirect('/channels'),
        '/settings/phone-numbers',
    );
    assert.equal(
        legacySettingsRedirect('/system/failed-jobs'),
        '/settings/failed-jobs',
    );
    assert.equal(
        legacySettingsRedirect('/settings/regional'),
        '/settings#regional',
    );
    assert.equal(
        legacySettingsRedirect('/settings/security'),
        '/settings#security',
    );
    assert.equal(legacySettingsRedirect('/settings/library'), '/library');
    assert.equal(legacySettingsRedirect('/settings/ai/models'), '/settings/ai');
    assert.equal(legacySettingsRedirect('/usersx'), null);
    assert.equal(legacySettingsRedirect('/settings'), null);
});

test('wizard steps follow the plan and the platform', () => {
    assert.deepEqual(wizardSteps({ customSmtp: false }), [
        'organization',
        'industry',
        'language',
        'region',
        'whatsapp',
        'security',
        'team',
    ]);
    assert.equal(wizardSteps({ customSmtp: true }).length, 8);
    assert.equal(wizardSteps({ customSmtp: true })[4], 'email');
    const steps = wizardSteps({ customSmtp: false });
    assert.equal(startIndex(steps, []), -1);
    assert.equal(startIndex(steps, ['organization']), 1);
    // A step of another plan (e-mail) done earlier does not block the rest.
    assert.equal(
        startIndex(steps, [
            'organization',
            'industry',
            'language',
            'region',
            'email',
        ]),
        4,
    );
    assert.equal(startIndex(steps, [...steps]), steps.length);
    assert.deepEqual(whatsappMethods(true, true), ['tech_provider', 'own_app']);
    assert.deepEqual(whatsappMethods(true, false), ['tech_provider']);
    assert.deepEqual(whatsappMethods(false, true), ['own_app']);
    assert.deepEqual(whatsappMethods(false, false), []);
});

test('sector suggestions', () => {
    assert.equal(INDUSTRIES.length, 8);
    assert.ok(isIndustry('health') && !isIndustry('farming'));
    for (const i of INDUSTRIES) {
        const g = sectorGuide(i, 'tr');
        assert.ok(g.packs.length >= 3, `${i}: packs`);
        assert.equal(g.packs[0], 'automation-welcome');
        assert.ok(g.packs.every((k) => k.startsWith('automation-')));
        if (i !== 'other') {
            assert.ok(g.templates.length >= 2, `${i}: templates`);
            assert.ok(g.tips.length >= 1, `${i}: tips`);
        }
        for (const t of g.templates) {
            assert.notEqual(t.category, 'AUTHENTICATION');
            assert.match(t.name, /^[a-z0-9_]+$/);
        }
    }
    const health = sectorGuide('health', 'en');
    assert.equal(health.templates[0]!.name, 'appointment_reminder');
    assert.equal(
        sectorGuide('health', 'tr').templates[0]!.name,
        'randevu_hatirlatma',
    );
    // The ready automations are installed in the Market, never queued.
    assert.deepEqual(defaultSelection(health).automations, []);
    assert.deepEqual(
        defaultSelection(health).templates,
        health.templates.map((t) => t.key),
    );
    assert.equal(
        solutionPath('health', 'en'),
        '/en/solutions/healthcare-and-clinics',
    );
    assert.equal(solutionPath('other', 'tr'), '/solutions');
});

test('a guide template becomes a draft with examples and buttons', () => {
    const t = sectorGuide('health', 'tr').templates[0]!;
    assert.equal(variableCount(t.body), 4);
    const d = templateDraft(t, 'health', 'tr');
    assert.equal(d.language, 'tr');
    assert.equal(d.source, 'sector:health');
    const body = d.components[0] as { example: { body_text: string[][] } };
    assert.equal(body.example.body_text[0]!.length, 4);
    const buttons = d.components[1] as { buttons: { type: string }[] };
    assert.ok(buttons.buttons.every((b) => b.type === 'QUICK_REPLY'));
});
