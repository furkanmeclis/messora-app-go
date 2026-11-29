import {
    checkWebhookUrl,
    createKeyBody,
    developerSections,
    endpointBody,
    endpointPatch,
    eventGroupOf,
    groupScopes,
    type WebhookEndpoint,
} from '@/features/developer/api';

const plan = (features: string[]) => ({ plan: { features } });

describe('developerSections', () => {
    test('nothing before /me loads', () => {
        expect(developerSections(undefined)).toEqual([]);
    });

    test('connected apps for everyone, the rest by permission', () => {
        expect(
            developerSections({
                permissions: ['contacts.read'],
                tenant: plan(['mcp_server']),
            }).map((s) => s.key),
        ).toEqual(['mcp']);
        expect(
            developerSections({
                permissions: ['api_keys.manage', 'webhooks.manage'],
                tenant: plan(['public_api', 'webhooks', 'mcp_server']),
            }).map((s) => [s.key, s.locked]),
        ).toEqual([
            ['apiKeys', false],
            ['webhooks', false],
            ['mcp', false],
        ]);
    });

    test('plan locks per section; no plan information locks nothing', () => {
        const locked = developerSections({
            permissions: ['api_keys.manage', 'webhooks.manage'],
            tenant: plan(['webhooks']),
        });
        expect(locked.map((s) => [s.key, s.locked])).toEqual([
            ['apiKeys', true],
            ['webhooks', false],
            ['mcp', true],
        ]);
        expect(
            developerSections({ permissions: ['api_keys.manage'] }).every(
                (s) => !s.locked,
            ),
        ).toBe(true);
    });
});

describe('API keys', () => {
    test('scopes are grouped by module and described from the catalogue', () => {
        const g = groupScopes(
            ['messages.send', 'contacts.update', 'contacts.read'],
            [
                {
                    key: 'contacts.read',
                    module: 'contacts',
                    description: 'Read contacts',
                },
            ],
        );
        expect(g).toEqual([
            {
                module: 'contacts',
                scopes: [
                    { key: 'contacts.read', description: 'Read contacts' },
                    { key: 'contacts.update', description: 'contacts.update' },
                ],
            },
            {
                module: 'messages',
                scopes: [
                    { key: 'messages.send', description: 'messages.send' },
                ],
            },
        ]);
    });

    test('create body: trimmed name, unique scopes, optional expiry', () => {
        expect(
            createKeyBody({
                name: '  CRM ',
                scopes: ['a.b', 'a.b', 'c.d'],
                expiresDays: '',
            }),
        ).toEqual({ ok: true, body: { name: 'CRM', scopes: ['a.b', 'c.d'] } });
        expect(
            createKeyBody({ name: 'x', scopes: ['a.b'], expiresDays: '30' }),
        ).toEqual({
            ok: true,
            body: { name: 'x', scopes: ['a.b'], expires_in_days: 30 },
        });
        expect(
            createKeyBody({ name: ' ', scopes: ['a.b'], expiresDays: '' }),
        ).toEqual({ ok: false, error: 'name' });
        expect(
            createKeyBody({ name: 'x', scopes: [], expiresDays: '' }),
        ).toEqual({ ok: false, error: 'scopes' });
        expect(
            createKeyBody({ name: 'x', scopes: ['a.b'], expiresDays: '0' }),
        ).toEqual({ ok: false, error: 'expires' });
        expect(
            createKeyBody({ name: 'x', scopes: ['a.b'], expiresDays: '1.5' }),
        ).toEqual({ ok: false, error: 'expires' });
    });
});

describe('webhooks', () => {
    test('URL checks as on the web', () => {
        expect(checkWebhookUrl('')).toBe('empty');
        expect(checkWebhookUrl('example.com')).toBe('invalid');
        expect(checkWebhookUrl('ftp://example.com/x')).toBe('scheme');
        expect(checkWebhookUrl('https://u:p@example.com/x')).toBe(
            'credentials',
        );
        expect(checkWebhookUrl('https://example.com/hooks')).toBeNull();
    });

    test('event groups', () => {
        expect(eventGroupOf('message.received')).toBe('messages');
        expect(eventGroupOf('conversation.closed')).toBe('conversations');
        expect(eventGroupOf('campaign.failed')).toBe('campaigns');
        expect(eventGroupOf('contact.opted_in')).toBe('contacts');
        expect(eventGroupOf('webhook.test')).toBe('other');
    });

    const before: WebhookEndpoint = {
        id: 'e1',
        url: 'https://a.example/h',
        description: 'CRM',
        event_types: ['message.status', 'message.received'],
        active: true,
        secret_last4: 'abcd',
        failure_streak: 0,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
    };

    test('create body is trimmed with sorted unique events', () => {
        expect(
            endpointBody({
                url: ' https://a.example/h ',
                description: ' x ',
                events: [
                    'message.status',
                    'message.received',
                    'message.status',
                ],
                active: false,
            }),
        ).toEqual({
            url: 'https://a.example/h',
            description: 'x',
            event_types: ['message.received', 'message.status'],
            active: false,
        });
    });

    test('patch sends only what changed (order of events ignored)', () => {
        expect(
            endpointPatch(before, {
                url: before.url,
                description: 'CRM',
                events: ['message.received', 'message.status'],
                active: true,
            }),
        ).toBeNull();
        expect(
            endpointPatch(before, {
                url: before.url,
                description: 'CRM',
                events: ['message.received'],
                active: false,
            }),
        ).toEqual({ active: false, event_types: ['message.received'] });
    });
});
