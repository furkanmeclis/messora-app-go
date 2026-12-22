import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
    expect,
    test,
    type APIRequestContext,
    type Page,
} from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * The MCP server: an AI client registers itself, a member
 * allows it on the consent screen (recognised logo, workspace, tool
 * packs), the client exchanges the code with PKCE and calls tools as the
 * member; the call shows in the audit log "via Claude", the member sees
 * and disconnects the app in Settings → Connected apps, an unverified
 * client gets the warning, and the platform admin sees the connections.
 * Needs identity.spec.ts (ari@example.com).
 *
 * With E2E_SHOTS=<dir> it saves light and dark screenshots.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const MINA = { email: 'mina@example.com', password: 'Another-strong-pass-73' };
const PERMISSIONS = [
    'contacts.read',
    'contacts.create',
    'contacts.update',
    'conversations.read',
    'conversations.reply',
    'templates.read',
    'campaigns.read',
    'search.read',
    'library.read',
    'audit.read',
    'api_keys.manage',
];
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const TAG = String(Date.now()).slice(-6);

function sql(query: string): string {
    return execFileSync(
        'docker',
        [
            'compose',
            '-p',
            PROJECT,
            'exec',
            '-T',
            'postgres',
            'sh',
            '-c',
            'PGOPTIONS="-c app.tenant_id=00000000-0000-0000-0000-000000000001" psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

async function signIn(page: Page, who: { email: string; password: string }) {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(who.email);
    await page.getByLabel('Password', { exact: true }).fill(who.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    // The home's heading greets whoever signed in.
    await expect(page.getByTestId('home-heading')).toBeVisible();
}

async function shoot(page: Page, name: string, full = false) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.waitForTimeout(300);
        await page.screenshot({
            path: join(SHOTS, `${name}-${scheme}.png`),
            fullPage: full,
        });
    }
    await page.emulateMedia({ colorScheme: 'light' });
}

async function register(
    request: APIRequestContext,
    name: string,
    redirect: string,
): Promise<string> {
    const r = await request.post('/oauth/register', {
        data: {
            client_name: name,
            redirect_uris: [redirect],
            token_endpoint_auth_method: 'none',
        },
    });
    expect(r.status()).toBe(201);
    return (await r.json()).client_id;
}

function pkce() {
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    return { verifier, challenge };
}

function authorizeUrl(clientId: string, redirect: string, challenge: string) {
    const q = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        redirect_uri: redirect,
        state: `st-${TAG}`,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        scope: 'contacts inbox messaging templates campaigns insights library',
    });
    return `/oauth/authorize?${q}`;
}

async function rpc(
    request: APIRequestContext,
    token: string,
    method: string,
    params: unknown = {},
) {
    return request.post('/mcp', {
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json, text/event-stream',
            'MCP-Protocol-Version': '2025-06-18',
        },
        data: { jsonrpc: '2.0', id: 1, method, params },
    });
}

test.describe.configure({ mode: 'serial' });

const state: { token?: string } = {};

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    sql(`
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_mcp', 'MCP (E2E)', 25)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['${PERMISSIONS.join("','")}']) k ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${MINA.email}', 'Mina Yapay', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
});

test('an AI client is allowed on the consent screen and works as the member', async ({
    page,
    request,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Discovery as a client does it.
    const meta = await (
        await request.get('/.well-known/oauth-authorization-server')
    ).json();
    expect(meta.code_challenge_methods_supported).toEqual(['S256']);
    expect(meta.authorization_endpoint).toMatch(/\/oauth\/authorize$/);

    const clientId = await register(request, 'Claude', REDIRECT);
    const { verifier, challenge } = pkce();
    // The browser ends at Claude's callback: caught here.
    let callback = '';
    await page.route('https://claude.ai/**', (route) => {
        callback = route.request().url();
        return route.fulfill({ status: 200, body: 'ok' });
    });

    await signIn(page, MINA);
    await page.goto(authorizeUrl(clientId, REDIRECT, challenge));
    const card = page.getByTestId('consent-card');
    await expect(card).toBeVisible();
    await expect(
        card.getByRole('heading', {
            name: 'Claude wants to work in your Messora workspace',
        }),
    ).toBeVisible();
    await expect(card.getByTestId('mcp-logo-claude')).toBeVisible();
    await expect(card.getByTestId('consent-verified')).toBeVisible();
    await expect(card.getByTestId('consent-workspace')).toContainText(
        'Acme E2E',
    );
    await expect(card.getByTestId('consent-redirect')).toContainText(
        'claude.ai',
    );
    // A pack the role has no tools in cannot be chosen.
    await expect(card.getByTestId('consent-category-campaigns')).toBeEnabled();
    await shoot(page, 'consent', true);

    // Leave the library out.
    await card.getByTestId('consent-category-library').click();
    await card.getByTestId('consent-approve').click();
    await expect.poll(() => callback).toContain('code=');
    const cb = new URL(callback);
    expect(cb.searchParams.get('state')).toBe(`st-${TAG}`);

    const tok = await request.post('/oauth/token', {
        form: {
            grant_type: 'authorization_code',
            code: cb.searchParams.get('code')!,
            redirect_uri: REDIRECT,
            code_verifier: verifier,
            client_id: clientId,
        },
    });
    expect(tok.status()).toBe(200);
    const tokens = await tok.json();
    expect(tokens.scope).not.toContain('library');
    state.token = tokens.access_token;

    const list = await rpc(request, state.token!, 'tools/list');
    expect(list.status()).toBe(200);
    const names = (await list.json()).result.tools.map(
        (t: { name: string }) => t.name,
    );
    expect(names).toContain('create_contact');
    expect(names).toContain('reply_to_conversation');
    expect(names).not.toContain('create_webhook_endpoint');
    expect(names).not.toContain('list_media_assets');

    const call = await rpc(request, state.token!, 'tools/call', {
        name: 'create_contact',
        arguments: { phone: `+90532${TAG}9`, name: `MCP Kişi ${TAG}` },
    });
    const result = (await call.json()).result;
    expect(result.isError ?? false).toBe(false);

    // The audit log names the app the member acted through.
    await page.goto('/settings/audit-log');
    await expect(page.getByTestId('audit-via-mcp').first()).toContainText(
        'via Claude (MCP)',
    );
    await shoot(page, 'audit-log');
    expect(errors, 'browser errors').toEqual([]);
});

test('an unverified client gets a warning', async ({ page, request }) => {
    const clientId = await register(
        request,
        'Claude',
        'https://evil.example/callback',
    );
    await signIn(page, MINA);
    await page.goto(
        authorizeUrl(
            clientId,
            'https://evil.example/callback',
            pkce().challenge,
        ),
    );
    const card = page.getByTestId('consent-card');
    await expect(card.getByTestId('consent-unverified')).toBeVisible();
    await expect(card.getByTestId('mcp-logo-generic')).toBeVisible();
    await expect(card).toContainText('This app calls itself Claude');
    await shoot(page, 'consent-unverified', true);
    // A broken request has no way back to a client.
    await page.goto(
        '/oauth/authorize?client_id=mcp_unknown&response_type=code',
    );
    await expect(page.getByTestId('consent-error')).toBeVisible();
});

test('the member sees and disconnects the app', async ({ page, request }) => {
    await signIn(page, MINA);
    await page.goto('/settings/connected-apps');
    await expect(page.getByTestId('mcp-endpoint-url')).toHaveText(/\/mcp$/);
    const row = page.getByTestId('mcp-connection').first();
    await expect(row).toContainText('Claude');
    await shoot(page, 'connected-apps', true);
    await page.getByTestId('mcp-disconnect').first().click();
    await page.getByRole('button', { name: 'Disconnect' }).last().click();
    await expect(page.getByText('App disconnected')).toBeVisible();
    const after = await rpc(request, state.token!, 'tools/list');
    expect(after.status()).toBe(401);
    expect(after.headers()['www-authenticate']).toContain('resource_metadata');
});

test('the platform admin lists the connections', async ({ page }) => {
    test.skip(!process.env.E2E_ADMIN_URL, 'needs the admin host');
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/mcp-connections');
    await expect(page.getByTestId('mcp-row').first()).toContainText(
        'mina@example.com',
    );
    await shoot(page, 'admin-mcp');
});
