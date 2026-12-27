import config from '../../app.config';
import web from '../../../web/src/lib/app-links.json';
import {
    APP_LINK_HOSTS,
    APP_LINK_PATHS,
    linkedWorkspace,
    nativeIntentPath,
    parseAppLink,
    resolveLink,
    type LinkWorkspace,
} from '@/navigation/app-links';
import { routeForPath } from '@/navigation/deep-links';
import { keepPendingLink, takePendingLink } from '@/navigation/pending-link';

const T1 = '8a1d0f6e-1b2c-4d3e-8f40-5a6b7c8d9e01';
const T2 = '2c4e6a80-1b2c-4d3e-8f40-5a6b7c8d9e02';
const C = '91b0c2d4-1b2c-4d3e-8f40-5a6b7c8d9e03';
const APP = 'https://app.messora.tech';

const ws = (
    id: string,
    tenantId: string | undefined,
    signedIn = true,
    host = 'app.messora.tech',
): LinkWorkspace => ({
    id,
    host,
    origin: `https://${host}`,
    tenantId,
    signedIn,
});

describe('the allow-list', () => {
    it('is the same in the app and the panel', () => {
        expect(APP_LINK_PATHS).toEqual({
            exact: web.exact,
            prefixes: web.prefixes,
            tokens: web.tokens,
        });
    });

    it('is what the native config associates', () => {
        expect(config.ios?.associatedDomains).toEqual(
            // And the base domain, for passkeys (docs/SIGN_IN.md).
            [
                ...APP_LINK_HOSTS.map((h) => `applinks:${h}`),
                'webcredentials:messora.tech',
            ],
        );
        const filter = config.android?.intentFilters?.[0];
        expect(filter?.autoVerify).toBe(true);
        const data = (filter?.data ?? []) as {
            host?: string;
            path?: string;
            pathPrefix?: string;
        }[];
        expect(new Set(data.map((d) => d.host))).toEqual(
            new Set(APP_LINK_HOSTS),
        );
        expect(data.map((d) => d.path ?? d.pathPrefix).sort()).toEqual(
            [
                ...APP_LINK_PATHS.exact,
                ...APP_LINK_PATHS.prefixes,
                ...APP_LINK_PATHS.tokens,
            ].sort(),
        );
    });
});

describe('parseAppLink', () => {
    it('reads screens and their workspace', () => {
        expect(
            parseAppLink(`${APP}/inbox?status=all&c=${C}&workspace=${T1}`),
        ).toEqual({
            kind: 'app',
            host: 'app.messora.tech',
            origin: APP,
            path: `/inbox?status=all&c=${C}&workspace=${T1}`,
            workspace: T1,
        });
        expect(
            parseAppLink(`${APP}/campaigns/${C}?workspace=${T1.toUpperCase()}`),
        ).toMatchObject({ kind: 'app', workspace: T1 });
    });

    it('reads token pages, only with their token', () => {
        expect(
            parseAppLink(`${APP}/reset-password?token=msr_x&workspace=${T1}`),
        ).toEqual({
            kind: 'token',
            host: 'app.messora.tech',
            origin: APP,
            url: `${APP}/reset-password?token=msr_x&workspace=${T1}`,
            workspace: T1,
        });
        expect(parseAppLink(`${APP}/reset-password`)).toEqual({
            kind: 'browser',
            url: `${APP}/reset-password`,
        });
    });

    it('leaves billing, developer pages and other hosts to the browser', () => {
        for (const url of [
            `${APP}/settings/billing?workspace=${T1}`,
            `${APP}/settings/plan`,
            `${APP}/settings/api-keys`,
            `${APP}/settings/webhooks`,
            `${APP}/forgot-password`,
            'https://acme.example.com/inbox',
            'https://admin.messora.tech/tickets/1',
        ]) {
            expect(parseAppLink(url)).toEqual({ kind: 'browser', url });
        }
    });

    it('reads the app scheme as a path on the shared host', () => {
        expect(parseAppLink(`messora://campaigns/${C}`)).toMatchObject({
            kind: 'app',
            path: `/campaigns/${C}`,
        });
        expect(parseAppLink('messora:///inbox?c=1')).toMatchObject({
            kind: 'app',
            path: '/inbox?c=1',
        });
        expect(parseAppLink('messora://')).toMatchObject({
            kind: 'app',
            path: '/',
        });
    });

    it('ignores what is not a link', () => {
        expect(parseAppLink('')).toBeNull();
        expect(parseAppLink(undefined)).toBeNull();
        expect(parseAppLink('/inbox')).toBeNull();
        expect(
            parseAppLink('exp+messora://expo-development-client/'),
        ).toBeNull();
        expect(parseAppLink('http://app.messora.tech/inbox')).toBeNull();
    });
});

describe('nativeIntentPath', () => {
    it('sends app links and the app scheme to /open', () => {
        const url = `${APP}/support/${C}?workspace=${T1}`;
        expect(nativeIntentPath(url)).toBe(
            `/open?url=${encodeURIComponent(url)}`,
        );
        expect(nativeIntentPath('messora://inbox')).toBe(
            `/open?url=${encodeURIComponent('messora://inbox')}`,
        );
    });

    it('treats a bare app scheme as a normal start', () => {
        // How the system starts the app with no link (e.g. from TestFlight):
        // it must open the app's start, not the overview in the More tab.
        expect(nativeIntentPath('messora://')).toBe('/');
        expect(nativeIntentPath('messora:///')).toBe('/');
        expect(nativeIntentPath('messora:///?x=1')).toBe(
            `/open?url=${encodeURIComponent('messora:///?x=1')}`,
        );
    });

    it('leaves internal paths and other URLs alone', () => {
        for (const p of [
            '/inbox',
            '/open?url=x',
            'messora://open?url=x',
            'exp+messora://expo-development-client/?url=x',
            'https://example.com/inbox',
        ]) {
            expect(nativeIntentPath(p)).toBe(p);
        }
    });
});

describe('resolveLink', () => {
    const link = (path: string) => parseAppLink(`${APP}${path}`)!;

    it('opens the screen in the signed-in workspace the link names', () => {
        const list = [ws('a', T1), ws('b', T2)];
        expect(
            resolveLink(link(`/campaigns/${C}?workspace=${T2}`), list, 'a'),
        ).toEqual({
            action: 'navigate',
            workspaceId: 'b',
            href: `/campaigns/${C}`,
        });
    });

    it('uses the active workspace when the link names none', () => {
        const list = [ws('a', T1), ws('b', T2)];
        expect(resolveLink(link(`/support/${C}`), list, 'b')).toEqual({
            action: 'navigate',
            workspaceId: 'b',
            href: `/support/${C}`,
        });
    });

    it('signs in first when the workspace is not signed in here', () => {
        const list = [ws('a', T1, false)];
        expect(
            resolveLink(link(`/inbox?c=${C}&workspace=${T1}`), list, 'a'),
        ).toEqual({
            action: 'sign-in',
            origin: APP,
            workspace: T1,
        });
        expect(resolveLink(link('/notifications'), [], null)).toEqual({
            action: 'sign-in',
            origin: APP,
            workspace: undefined,
        });
    });

    it('names another workspace only after a sign-in', () => {
        const list = [ws('a', T1)];
        const l = link(`/inbox?c=${C}&workspace=${T2}`);
        expect(resolveLink(l, list, 'a')).toMatchObject({ action: 'sign-in' });
        expect(resolveLink(l, list, 'a', true)).toEqual({
            action: 'wrong-workspace',
            origin: APP,
            url: `${APP}/inbox?c=${C}&workspace=${T2}`,
            workspace: T2,
        });
    });

    it('opens token pages in the browser tab, then the workspace', () => {
        const l = link(`/invite?token=msi_x&workspace=${T1}`);
        expect(resolveLink(l, [], null)).toEqual({
            action: 'token',
            url: `${APP}/invite?token=msi_x&workspace=${T1}`,
            origin: APP,
            workspaceId: undefined,
            workspace: T1,
        });
        expect(resolveLink(l, [ws('a', T1)], 'a')).toMatchObject({
            workspaceId: 'a',
        });
    });

    it('passes browser links through', () => {
        const l = parseAppLink(`${APP}/settings/billing`)!;
        expect(resolveLink(l, [ws('a', T1)], 'a')).toEqual({
            action: 'browser',
            url: `${APP}/settings/billing`,
        });
    });
});

describe('the route map of docs/DEEP_LINKS.md', () => {
    it.each([
        [`/inbox?status=all&c=${C}`, `/inbox/${C}`],
        [`/campaigns/${C}`, `/campaigns/${C}`],
        ['/campaigns/new', '/campaigns/new'],
        [`/contacts/import/${C}`, '/contacts'],
        [`/automations/${C}`, `/automations/${C}`],
        [`/support/${C}`, `/support/${C}`],
        ['/account/security', '/settings/security'],
        ['/account/notifications', '/notifications/preferences'],
        ['/notifications', '/notifications'],
        ['/settings/meta', '/channels'],
        ['/settings/phone-numbers', '/channels'],
        ['/contacts', '/contacts'],
        ['/', '/overview'],
    ])('%s opens %s', (path, href) => {
        expect(routeForPath(path).href).toBe(href);
    });
});

describe('pending link', () => {
    it('is taken once, within ten minutes', async () => {
        await keepPendingLink('https://app.messora.tech/inbox', 1000);
        expect(await takePendingLink(2000)).toBe(
            'https://app.messora.tech/inbox',
        );
        expect(await takePendingLink(3000)).toBeNull();
        await keepPendingLink('x', 0);
        expect(await takePendingLink(11 * 60 * 1000)).toBeNull();
    });

    it('reads workspace IDs', () => {
        expect(linkedWorkspace(` ${T1.toUpperCase()} `)).toBe(T1);
        expect(linkedWorkspace('acme')).toBeUndefined();
        expect(linkedWorkspace(undefined)).toBeUndefined();
    });
});
