import { appVersionHeaderValue } from '@/api/app-version';
import { fetchPlatformRules } from '@/app-update/app-config';
import {
    compareVersions,
    updateMessage,
    updateNeed,
    type PlatformRules,
} from '@/app-update/version';
import { reconcileLocale, systemTagFor } from '@/i18n/system-language';
import { routePattern, scrubStack, scrubText } from '@/reporting/scrub';
import { emptyState, mayAsk, RULES, withLaunch } from '@/review/review';
import { chooseSplashMode } from '@/ui/animated-splash';
import { nextRestOffset, pullDistance } from '@/ui/kit/brand-refresh';

const rules = (over: Partial<PlatformRules> = {}): PlatformRules => ({
    latest_version: '',
    minimum_version: '',
    store_url: 'https://apps.apple.com/app/id6842808570',
    message_tr: '',
    message_en: '',
    ...over,
});

describe('versions', () => {
    it.each([
        ['1.0.10', '1.0.9', 1],
        ['1.0.1', '1.0.1', 0],
        ['1.0', '1.0.0', 0],
        ['1.0.1-beta.2', '1.0.1', -1],
        ['1.0.1-beta.2', '1.0.1-beta.10', -1],
        ['2.0.0', '10.0.0', -1],
    ])('%s vs %s', (a, b, want) => {
        expect(compareVersions(a, b)).toBe(want);
    });

    it('is null for something that is not a version', () => {
        expect(compareVersions('abc', '1.0.0')).toBeNull();
    });

    it('requires an update below the minimum and hints below the latest', () => {
        const r = rules({ minimum_version: '1.0.1', latest_version: '1.0.3' });
        expect(updateNeed('1.0.0', r).kind).toBe('required');
        expect(updateNeed('1.0.2', r)).toEqual({
            kind: 'available',
            rules: r,
            version: '1.0.3',
        });
        expect(updateNeed('1.0.3', r).kind).toBe('none');
        expect(updateNeed('1.0.0', rules()).kind).toBe('none');
        expect(updateNeed(null, r).kind).toBe('none');
        expect(updateNeed('1.0.0', null).kind).toBe('none');
    });

    it('picks the admin message in Turkish or English', () => {
        const r = rules({ message_tr: ' Güncelle ', message_en: '' });
        expect(updateMessage(r, 'tr')).toBe('Güncelle');
        expect(updateMessage(r, 'en')).toBeNull();
        expect(updateMessage(r, 'de')).toBeNull();
    });

    it('sends only a well-formed version header', () => {
        expect(appVersionHeaderValue('1.0.1')).toBe('1.0.1');
        expect(appVersionHeaderValue('1.0.1-rc.1')).toBe('1.0.1-rc.1');
        expect(appVersionHeaderValue('1.0 ; drop')).toBeUndefined();
        expect(appVersionHeaderValue(null)).toBeUndefined();
    });
});

describe('app config', () => {
    const ok = (body: unknown) =>
        jest.fn(
            async (_url: RequestInfo | URL) =>
                ({ ok: true, json: async () => body }) as Response,
        );

    it('reads this platform’s rules', async () => {
        const ios = rules({ minimum_version: '1.0.1' });
        const fetchFn = ok({ data: { ios, android: rules() } });
        await expect(
            fetchPlatformRules('https://app.messora.tech', {
                fetchFn,
                platform: 'ios',
            }),
        ).resolves.toEqual(ios);
        expect(String(fetchFn.mock.calls[0]![0])).toBe(
            'https://app.messora.tech/api/v1/mobile/app-config',
        );
    });

    it('skips the check when the server fails or answers nonsense', async () => {
        const failing = jest.fn(async () => {
            throw new Error('offline');
        });
        await expect(
            fetchPlatformRules('https://x.test', { fetchFn: failing }),
        ).resolves.toBeNull();
        await expect(
            fetchPlatformRules('https://x.test', {
                fetchFn: ok({ data: { ios: 'nope' } }),
                platform: 'ios',
            }),
        ).resolves.toBeNull();
        const notOk = jest.fn(
            async () => ({ ok: false, json: async () => ({}) }) as Response,
        );
        await expect(
            fetchPlatformRules('https://x.test', { fetchFn: notOk }),
        ).resolves.toBeNull();
    });
});

describe('system language', () => {
    it('follows the system again when it was changed in the settings', () => {
        expect(
            reconcileLocale({
                preference: 'en',
                system: 'de',
                lastSystem: 'en',
            }),
        ).toBe('system');
    });

    it('keeps the choice otherwise', () => {
        expect(
            reconcileLocale({
                preference: 'en',
                system: 'en',
                lastSystem: 'tr',
            }),
        ).toBe('en');
        expect(
            reconcileLocale({
                preference: 'tr',
                system: 'tr',
                lastSystem: 'tr',
            }),
        ).toBe('tr');
        expect(
            reconcileLocale({
                preference: 'tr',
                system: 'de',
                lastSystem: null,
            }),
        ).toBe('tr');
        expect(
            reconcileLocale({
                preference: 'system',
                system: 'de',
                lastSystem: 'en',
            }),
        ).toBe('system');
    });

    it('writes a tag only for an explicit choice', () => {
        expect(systemTagFor('tr')).toBe('tr');
        expect(systemTagFor('system')).toBeNull();
    });
});

describe('error report privacy', () => {
    it('reduces paths to route patterns', () => {
        expect(
            routePattern(
                '/(app)/(tabs)/inbox/0b5c1e2a-1111-4222-8333-444455556666?x=1',
            ),
        ).toBe('/inbox/:id');
        expect(routePattern('/contacts/12345')).toBe('/contacts/:id');
        expect(routePattern('/')).toBe('/');
    });

    it('removes personal data and tokens from text', () => {
        const out = scrubText(
            'ayse@example.com +90 532 123 45 67 Bearer abc.def msa_secret123 https://x.test/a?token=1',
            500,
        );
        expect(out).not.toMatch(/ayse|532|abc\.def|secret123|token=1/);
        expect(out).toContain('<email>');
        expect(out).toContain('<number>');
        expect(scrubText('x'.repeat(50), 10)).toHaveLength(10);
    });

    // Made-up identities in MetricKit's form.
    const BINARY = '11111111-2222-3333-4444-555555555555';
    const PERSON = '0b5c1e2a-1111-4222-8333-444455556666';
    const tree = JSON.stringify({
        callStacks: [
            { threadAttributed: true, callStackRootFrames: [] },
            {
                threadAttributed: false,
                callStackRootFrames: [
                    {
                        binaryUUID: BINARY,
                        offsetIntoBinaryTextSegment: 123456789,
                        sampleCount: 1,
                        binaryName: 'libsystem_kernel.dylib',
                        address: 6442450944,
                    },
                ],
            },
        ],
        callStackPerThread: true,
    });

    it('keeps the binaries of an iOS crash, and its JSON', () => {
        for (const text of [
            tree,
            JSON.stringify(JSON.parse(tree), null, 2).replace(/":/g, '" :'),
        ]) {
            const out = JSON.parse(scrubStack(text, 32_000));
            const frame = out.callStacks[1].callStackRootFrames[0];
            expect(frame).toEqual({
                binaryUUID: BINARY,
                offsetIntoBinaryTextSegment: 123456789,
                sampleCount: 1,
                binaryName: 'libsystem_kernel.dylib',
                address: '<number>',
            });
        }
        expect(scrubStack(tree, 100)).toHaveLength(100);
        expect(() => scrubStack(tree.slice(0, 200), 32_000)).not.toThrow();
    });

    it('loosens no other rule for an iOS crash', () => {
        const out = scrubStack(
            `{"callStacks":[{"user":"${PERSON}","mail":"ayse@example.com","auth":"Bearer abc.def",` +
                `"binaryUUID":"ayse@example.com","offsetIntoBinaryTextSegment":905321234567,` +
                `"offsetIntoBinaryTextSegment":"+90 532 123 45 67","binaryName":"${PERSON}",` +
                `"note":"msa_secret123 https://x.test/a?token=1"}]}`,
            32_000,
        );
        expect(out).not.toMatch(/ayse|532|abc\.def|secret123|token=1|0b5c1e2a/);
        // The same fields in any other text are scrubbed as before.
        const text = `Error: {"callStacks":1,"binaryUUID":"${BINARY}","offsetIntoBinaryTextSegment":123456789}`;
        expect(scrubStack(text, 32_000)).toBe(scrubText(text, 32_000));
        expect(scrubText(text, 32_000)).not.toContain(BINARY);
    });
});

describe('review prompt', () => {
    const DAY = 86_400_000;
    const start = Date.UTC(2026, 11, 1, 9);

    it('counts one day of use per calendar day', () => {
        let s = emptyState(start);
        s = withLaunch(s, start);
        s = withLaunch(s, start + 3_600_000);
        s = withLaunch(s, start + DAY);
        expect(s.days).toBe(2);
    });

    it('asks only after enough use and not twice for one version', () => {
        const ready = {
            ...emptyState(start),
            days: RULES.minDays,
            score: RULES.minScore,
        };
        const later = start + RULES.minAgeDays * DAY;
        expect(mayAsk(ready, start + DAY, '1.0.1')).toBe(false);
        expect(mayAsk(ready, later, '1.0.1')).toBe(true);
        expect(mayAsk({ ...ready, score: 1 }, later, '1.0.1')).toBe(false);
        const asked = {
            ...ready,
            lastAskedAt: later,
            lastAskedVersion: '1.0.1',
        };
        expect(mayAsk(asked, later + DAY, '1.0.2')).toBe(false);
        expect(mayAsk(asked, later + RULES.gapDays * DAY, '1.0.1')).toBe(false);
        expect(mayAsk(asked, later + RULES.gapDays * DAY, '1.0.2')).toBe(true);
    });
});

describe('launch splash mode', () => {
    it('plays in full on a cold start and short otherwise', () => {
        const now = 1_000_000_000;
        expect(
            chooseSplashMode({ lastShownAt: null, fromLink: false, now }),
        ).toBe('full');
        expect(
            chooseSplashMode({ lastShownAt: null, fromLink: true, now }),
        ).toBe('short');
        expect(
            chooseSplashMode({
                lastShownAt: now - 60_000,
                fromLink: false,
                now,
            }),
        ).toBe('short');
        expect(
            chooseSplashMode({
                lastShownAt: now - 11 * 60_000,
                fromLink: false,
                now,
            }),
        ).toBe('full');
    });
});

describe('pull to refresh', () => {
    it('learns the resting offset and measures the pull from it', () => {
        let rest = nextRestOffset(null, -116);
        rest = nextRestOffset(rest, -100);
        expect(rest).toBe(-116);
        expect(pullDistance(rest, -188)).toBe(72);
        expect(pullDistance(rest, 40)).toBe(0);
        expect(pullDistance(null, -300)).toBe(0);
    });
});
