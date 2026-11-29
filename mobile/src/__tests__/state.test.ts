import {
    parsePreferences,
    defaultPreferences,
} from '@/preferences/preferences';
import { brandFromAppearance } from '@/workspace/brand';
import {
    addWorkspace,
    emptyState,
    parseWorkspaceState,
    removeWorkspace,
    switchWorkspace,
    type Workspace,
} from '@/workspace/workspaces';
import {
    findModule,
    modules,
    phoneTabFor,
    phoneTabs,
} from '@/navigation/modules';

const ws = (host: string): Workspace => ({
    host,
    origin: `https://${host}`,
    name: host,
    addedAt: '2026-11-29T00:00:00Z',
});

describe('preferences', () => {
    it('defaults to the system theme and language', () => {
        expect(parsePreferences(null)).toEqual(defaultPreferences);
        expect(parsePreferences('{not json')).toEqual(defaultPreferences);
    });

    it('keeps valid overrides and drops unknown values', () => {
        expect(
            parsePreferences(
                JSON.stringify({ theme: 'dark', locale: 'tr', haptics: false }),
            ),
        ).toEqual({
            theme: 'dark',
            locale: 'tr',
            haptics: false,
        });
        expect(
            parsePreferences(JSON.stringify({ theme: 'sepia', locale: 'de' })),
        ).toEqual(defaultPreferences);
    });
});

describe('workspaces', () => {
    it('adding makes a workspace active and does not duplicate it', () => {
        let s = addWorkspace(emptyState, ws('a.messora.tech'));
        s = addWorkspace(s, ws('b.messora.tech'));
        s = addWorkspace(s, ws('a.messora.tech'));
        expect(s.workspaces.map((w) => w.host)).toEqual([
            'b.messora.tech',
            'a.messora.tech',
        ]);
        expect(s.activeHost).toBe('a.messora.tech');
    });

    it('switching only goes to known workspaces', () => {
        const s = addWorkspace(
            addWorkspace(emptyState, ws('a.x.tech')),
            ws('b.x.tech'),
        );
        expect(switchWorkspace(s, 'a.x.tech').activeHost).toBe('a.x.tech');
        expect(switchWorkspace(s, 'evil.example.com')).toBe(s);
    });

    it('removing the active one falls back to another', () => {
        const s = addWorkspace(
            addWorkspace(emptyState, ws('a.x.tech')),
            ws('b.x.tech'),
        );
        expect(removeWorkspace(s, 'b.x.tech').activeHost).toBe('a.x.tech');
        expect(
            removeWorkspace(removeWorkspace(s, 'b.x.tech'), 'a.x.tech'),
        ).toEqual(emptyState);
    });

    it('stored state is validated', () => {
        expect(parseWorkspaceState('[]')).toEqual(emptyState);
        expect(
            parseWorkspaceState(
                JSON.stringify({
                    workspaces: [ws('a.x.tech'), { host: 1 }],
                    activeHost: 'gone',
                }),
            ),
        ).toEqual({ workspaces: [ws('a.x.tech')], activeHost: 'a.x.tech' });
    });
});

describe('workspace brand', () => {
    const appearance = {
        organization_name: 'Acme',
        default_locale: 'tr' as const,
        default_timezone: 'Europe/Istanbul',
        date_format: 'dmy' as never,
        time_format: '24h' as const,
        logo: { content_type: 'image/png', version: 'v 2' },
        setup_completed: true,
    };

    it('uses the workspace name and versioned logo', () => {
        expect(
            brandFromAppearance(ws('acme.messora.tech'), appearance),
        ).toEqual({
            name: 'Acme',
            logoUri: 'https://acme.messora.tech/api/v1/appearance/logo?v=v%202',
            accent: null,
        });
    });

    it('reads an accent when the API sends a valid one', () => {
        expect(
            brandFromAppearance(ws('a.x.tech'), {
                ...appearance,
                accent_color: '#0F766E',
            } as never).accent,
        ).toBe('#0F766E');
        expect(
            brandFromAppearance(ws('a.x.tech'), {
                ...appearance,
                accent_color: 'url(x)',
            } as never).accent,
        ).toBeNull();
    });

    it('falls back to Messora when appearance is unavailable', () => {
        expect(brandFromAppearance(ws('a.x.tech'), undefined)).toEqual({
            name: 'a.x.tech',
            logoUri: null,
            accent: null,
        });
    });
});

describe('modules', () => {
    it('has no billing anywhere', () => {
        for (const m of modules)
            expect(`${m.key} ${m.title}`).not.toMatch(
                /bill|plan|invoice|payment|card/i,
            );
    });

    it('phones show four tabs plus More', () => {
        expect(phoneTabs.map((m) => m.key)).toEqual([
            'inbox',
            'contacts',
            'notifications',
            'search',
        ]);
        expect(phoneTabFor('inbox')).toBe('inbox');
        expect(phoneTabFor('campaigns')).toBe('more');
        expect(findModule('settings')?.group).toBe('account');
    });
});
