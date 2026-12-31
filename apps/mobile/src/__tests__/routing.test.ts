import { normalizeFilters, qk } from '@/api/keys';
import { errorMessage } from '@/api/error-message';
import { ApiError } from '@/api/errors';
import { biometricName, shouldRelock, RELOCK_AFTER_MS } from '@/auth/biometric';
import { guardKeychain, SecureStorageError } from '@/auth/token-store';
import { inboxEffects } from '@/features/inbox/live';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';
import { parsePushData, routeForPath } from '@/navigation/deep-links';
import { channelsFor, websocketUrl } from '@/realtime/realtime';

const ID = '019a8c2e-4f1b-7a0e-9c3d-5e7a1000000e';

describe('deep links', () => {
    it.each([
        [`/inbox?status=all&c=${ID}`, `/inbox/${ID}`, true],
        [`/inbox/${ID.toUpperCase()}`, `/inbox/${ID}`, true],
        ['/inbox', '/inbox', true],
        ['/inbox?c=nope', '/inbox', true],
        ['/inbox?unread=1&workspace=x', '/inbox?filter=unread', true],
        ['/inbox?unread=true', '/inbox?filter=unread', true],
        ['/inbox?assignee=me', '/inbox?filter=mine', true],
        ['/inbox?assignee=unassigned', '/inbox?filter=unassigned', true],
        [
            '/inbox?assignee=unassigned&ai=waiting_human',
            '/inbox?filter=waitingHuman',
            true,
        ],
        ['/inbox?waiting=1&window=closing', '/inbox?filter=closing', true],
        ['/inbox?assignee=someone', '/inbox', true],
        [`/contacts/${ID}`, `/contacts/${ID}`, true],
        ['/contacts', '/contacts', true],
        ['/notifications', '/notifications', true],
        ['/ai-knowledge?tab=questions', '/questions', true],
        [
            '/ai-knowledge?tab=questions&show=waiting',
            '/questions?show=waiting',
            true,
        ],
        ['/ai-knowledge?tab=answers', '/questions', true],
        ['/ai-knowledge', '/notifications', false],
        ['/answer-reviews', '/answer-reviews', true],
        [
            '/answer-reviews?view=objections',
            '/answer-reviews?view=objections',
            true,
        ],
        ['/account/notifications', '/notifications/preferences', true],
        ['/campaigns/123', '/campaigns', true],
        [`/campaigns/${ID}`, `/campaigns/${ID}`, true],
        [`/automations/${ID}`, `/automations/${ID}`, true],
        [`/templates/offers/${ID}`, `/offers/${ID}`, true],
        [`/templates/${ID}`, `/templates/${ID}`, true],
        [`/support/${ID}`, `/support/${ID}`, true],
        [`/assistant?thread=${ID}`, `/assistant/${ID}`, true],
        [`/assistant?chat=${ID}`, `/assistant/${ID}`, true],
        ['/assistant/routines', '/assistant/routines', true],
        [
            `/assistant/routines?run=${ID}`,
            `/assistant/routines?run=${ID}`,
            true,
        ],
        ['/assistant/routines?run=x', '/assistant/routines', true],
        ['/assistant/settings', '/assistant/settings', true],
        ['/ai-profiles/suggestions', '/agents/suggestions', true],
        [`/ai-profiles/${ID}`, `/agents/${ID}`, true],
        ['/settings/team', '/team', true],
        ['/settings/phone-numbers', '/channels', true],
        ['/settings/audit-log', '/audit', true],
        ['/settings/api-keys', '/notifications', false],
        [`/settings/webhooks/${ID}`, '/notifications', false],
        ['/settings/connected-apps', '/ai-apps', true],
        ['/settings/billing', '/notifications', false],
        ['/settings/plan', '/notifications', false],
        ['/billing/invoices', '/notifications', false],
        ['/', '/overview', true],
        ['//evil.example.com/inbox', '/notifications', false],
        ['https://evil.example.com', '/notifications', false],
        ['', '/notifications', false],
    ])('%s → %s', (path, href, native) => {
        expect(routeForPath(path)).toEqual({ href, native });
    });

    it('reads push data', () => {
        expect(
            parsePushData({
                notification_id: 'n1',
                tenant_id: 't1',
                path: '/inbox',
                kind: 1,
            }),
        ).toEqual({
            notification_id: 'n1',
            tenant_id: 't1',
            path: '/inbox',
            kind: undefined,
            category: undefined,
            url: undefined,
        });
        expect(parsePushData(null)).toBeNull();
        expect(parsePushData({ other: 'x' })).toBeNull();
    });
});

describe('query keys', () => {
    it('are scoped by workspace and normalise filters', () => {
        expect(qk.conversations('w1')).toEqual(['ws', 'w1', 'conversations']);
        expect(
            qk.conversations('w1', {
                status: 'open',
                q: '  ayşe ',
                unread: false,
                assignee: undefined,
            }),
        ).toEqual(['ws', 'w1', 'conversations', { q: 'ayşe', status: 'open' }]);
        // Same filter in another order, same key.
        expect(
            qk.conversations('w1', { unread: true, status: 'open' }),
        ).toEqual(qk.conversations('w1', { status: 'open', unread: true }));
        expect(qk.messages('w1', 'c1')).toEqual([
            'ws',
            'w1',
            'conversation',
            'c1',
            'messages',
        ]);
        expect(qk.messages('w1', 'c1').slice(0, 4)).toEqual(
            qk.conversation('w1', 'c1'),
        );
        expect(normalizeFilters({ q: '   ' })).toEqual({});
    });
});

describe('realtime', () => {
    it('subscribes by role', () => {
        expect(channelsFor((p) => p === 'conversations.read_all')).toEqual([
            'inbox:all',
        ]);
        expect(channelsFor((p) => p === 'conversations.read')).toEqual([
            'inbox:unassigned',
        ]);
        expect(channelsFor(() => false)).toEqual([]);
    });

    it('connects to the workspace origin', () => {
        expect(websocketUrl('https://acme.messora.tech')).toBe(
            'wss://acme.messora.tech/connection/websocket',
        );
        expect(websocketUrl('http://10.0.2.2:8080')).toBe(
            'ws://10.0.2.2:8080/connection/websocket',
        );
    });

    it('maps inbox events onto the cache', () => {
        expect(inboxEffects('message.created', 'c')).toEqual([
            'lists',
            'thread',
            'conversation',
        ]);
        expect(inboxEffects('message.status', 'c')).toEqual(['thread']);
        expect(inboxEffects('message.status', undefined)).toEqual([]);
        // Reactions changed on a message: refresh that thread.
        expect(inboxEffects('message.updated', 'c')).toEqual(['thread']);
        expect(inboxEffects('realtime.resynced', undefined)).toEqual(['lists']);
        expect(inboxEffects('campaign.progress', 'c')).toEqual([]);
    });
});

describe('errors', () => {
    const t = createTranslator(dictionaries.en, 'en');
    const tr = createTranslator(dictionaries.tr, 'tr');

    it('explains the contact limit without billing', () => {
        const err = new ApiError(409, 'PLAN_LIMIT_REACHED', 'x', undefined, [
            { field: 'limit', code: 'contacts', message: '500' },
            { field: 'current', code: 'contacts', message: '500' },
        ]);
        for (const msg of [errorMessage(t, err), errorMessage(tr, err)]) {
            expect(msg).toContain('500');
            expect(msg).not.toMatch(/bill|plan|upgrade|fatura|yükselt|ödeme/i);
        }
    });

    it('maps known codes and network failures', () => {
        expect(
            errorMessage(t, new ApiError(401, 'INVALID_CREDENTIALS', 'x')),
        ).toBe(dictionaries.en.errors.INVALID_CREDENTIALS);
        expect(errorMessage(t, new TypeError('Network request failed'))).toBe(
            dictionaries.en.errors.network,
        );
        expect(errorMessage(t, new ApiError(500, 'BOOM', 'x'))).toBe(
            dictionaries.en.errors.generic,
        );
    });

    it('explains inactive extensions by their state, without upsell', () => {
        const inactive = (state: string) =>
            new ApiError(403, 'EXTENSION_NOT_ACTIVE', 'x', undefined, [
                { field: 'feature', code: 'ai_agents' },
                { field: 'extension', code: 'ai-agents' },
                { field: 'state', code: state },
            ]);
        expect(errorMessage(t, inactive('not_installed'))).toBe(
            dictionaries.en.errors.extensionNotInstalled,
        );
        expect(errorMessage(t, inactive('paused'))).toBe(
            dictionaries.en.errors.extensionPaused,
        );
        expect(errorMessage(t, inactive('not_entitled'))).toBe(
            dictionaries.en.errors.extensionNotEntitled,
        );
        expect(errorMessage(t, inactive('requires_inactive'))).toBe(
            dictionaries.en.errors.extensionRequiresInactive,
        );
        // An unknown state still reads as inactive.
        expect(errorMessage(t, inactive('later'))).toBe(
            dictionaries.en.errors.EXTENSION_NOT_ACTIVE,
        );
        for (const code of [
            'EXTENSION_NOT_OFFERED',
            'EXTENSION_REQUIRES',
            'EXTENSION_PURCHASE_REQUIRED',
            'EXTENSION_HAS_DEPENDENTS',
        ]) {
            const err = new ApiError(409, code, 'x');
            expect(errorMessage(t, err)).toBe(
                (dictionaries.en.errors as unknown as Record<string, string>)[
                    code
                ],
            );
            expect(errorMessage(tr, err)).not.toMatch(
                /bill|upgrade|fatura|yükselt|ödeme/i,
            );
        }
    });

    it('says the sign-in could not be stored when the keychain refuses', async () => {
        const failed = guardKeychain(async () => {
            throw new Error('Keychain access failed: -34018');
        });
        await expect(failed).rejects.toBeInstanceOf(SecureStorageError);
        const err = await failed.catch((e: unknown) => e);
        expect(errorMessage(t, err)).toBe(dictionaries.en.errors.secureStorage);
    });
});

describe('biometric lock', () => {
    it('relocks after a minute away', () => {
        expect(shouldRelock(RELOCK_AFTER_MS - 1)).toBe(false);
        expect(shouldRelock(RELOCK_AFTER_MS)).toBe(true);
    });

    it('names the method', () => {
        const t = createTranslator(dictionaries.en, 'en');
        expect(biometricName(t, 'fingerprint')).toBeTruthy();
    });
});
