import {
    parsePreferences,
    defaultPreferences,
} from '@/preferences/preferences';
import { brandFromAppearance } from '@/workspace/brand';
import {
    addWorkspace,
    emptyState,
    parseWorkspaceState,
    patchWorkspace,
    removeWorkspace,
    switchWorkspace,
    workspaceId,
    type Workspace,
} from '@/workspace/workspaces';
import {
    findModule,
    modules,
    phoneTabFor,
    phoneTabs,
} from '@/navigation/modules';

const ws = (host: string): Workspace => ({
    id: host,
    host,
    origin: `https://${host}`,
    name: host,
    signedIn: false,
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
            ...defaultPreferences,
            theme: 'dark',
            locale: 'tr',
            haptics: false,
        });
        expect(
            parsePreferences(JSON.stringify({ theme: 'sepia', locale: 'nl' })),
        ).toEqual(defaultPreferences);
        expect(parsePreferences(JSON.stringify({ locale: 'de' }))).toEqual({
            ...defaultPreferences,
            locale: 'de',
        });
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
        expect(s.activeId).toBe('a.messora.tech');
    });

    it('switching only goes to known workspaces', () => {
        const s = addWorkspace(
            addWorkspace(emptyState, ws('a.x.tech')),
            ws('b.x.tech'),
        );
        expect(switchWorkspace(s, 'a.x.tech').activeId).toBe('a.x.tech');
        expect(switchWorkspace(s, 'evil.example.com')).toBe(s);
    });

    it('removing the active one falls back to another', () => {
        const s = addWorkspace(
            addWorkspace(emptyState, ws('a.x.tech')),
            ws('b.x.tech'),
        );
        expect(removeWorkspace(s, 'b.x.tech').activeId).toBe('a.x.tech');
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
                    activeId: 'gone',
                }),
            ),
        ).toEqual({ workspaces: [ws('a.x.tech')], activeId: 'a.x.tech' });
    });

    it('keeps workspaces of the first app version as signed out', () => {
        const old = { host: 'a.x.tech', origin: 'https://a.x.tech', name: 'A' };
        expect(
            parseWorkspaceState(
                JSON.stringify({ workspaces: [old], activeHost: 'a.x.tech' }),
            ),
        ).toMatchObject({
            workspaces: [{ id: 'a.x.tech', signedIn: false }],
            activeId: 'a.x.tech',
        });
    });

    it('a signed-in workspace replaces its host added before sign-in', () => {
        const signedIn: Workspace = {
            ...ws('app.x.tech'),
            id: workspaceId('app.x.tech', 't1'),
            tenantId: 't1',
            signedIn: true,
        };
        const s = addWorkspace(
            addWorkspace(emptyState, ws('app.x.tech')),
            signedIn,
        );
        expect(s.workspaces.map((w) => w.id)).toEqual(['app.x.tech~t1']);
        // Two workspaces of one host live side by side.
        const other = { ...signedIn, id: 'app.x.tech~t2', tenantId: 't2' };
        expect(addWorkspace(s, other).workspaces).toHaveLength(2);
    });

    it('patches a workspace (signed out by the API)', () => {
        const s = addWorkspace(emptyState, {
            ...ws('a.x.tech'),
            signedIn: true,
        });
        expect(
            patchWorkspace(s, 'a.x.tech', { signedIn: false }).workspaces[0]
                ?.signedIn,
        ).toBe(false);
        expect(patchWorkspace(s, 'nope', { name: 'x' })).toBe(s);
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

    it('prefers the membership logo (it names the workspace at the shared host)', () => {
        expect(
            brandFromAppearance(
                { ...ws('app.x.tech'), logoUrl: 'https://cdn/x.png' },
                appearance,
            ).logoUri,
        ).toBe('https://cdn/x.png');
    });

    it('guesses no address when the workspace is known to have no logo', () => {
        expect(
            brandFromAppearance(
                { ...ws('app.x.tech'), logoUrl: null },
                appearance,
            ).logoUri,
        ).toBeNull();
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
        const tabs = (ora: boolean) => phoneTabs(ora).map((m) => m.key);
        expect(tabs(true)).toEqual([
            'inbox',
            'contacts',
            'assistant',
            'search',
        ]);
        // Without Ora the notifications keep their place.
        expect(tabs(false)).toEqual([
            'inbox',
            'contacts',
            'notifications',
            'search',
        ]);
        expect(phoneTabFor('inbox', true)).toBe('inbox');
        expect(phoneTabFor('assistant', true)).toBe('assistant');
        expect(phoneTabFor('assistant', false)).toBe('more');
        expect(phoneTabFor('campaigns', true)).toBe('more');
        expect(findModule('settings')?.group).toBe('account');
    });
});
