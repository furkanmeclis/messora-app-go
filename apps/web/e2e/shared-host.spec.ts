import { execFileSync } from 'node:child_process';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { PLATFORM, workspaceUrl } from './platform';

/**
 * Phase 17 WP10: the shared app host (docs/PHASE-17.md §5.14). Two
 * companies without own addresses (Growth) are both used at
 * app.<E2E_BASE_DOMAIN>: each session sees its own company only, a session
 * cookie stays on the host that set it, a person in both switches between
 * them on the same host, and a Growth company's old sub-domain sends the
 * browser to the shared host. tenant-hosts.spec.ts covers Kurumsal
 * companies on their own sub-domains. Needs identity.spec.ts first (a
 * password hash to reuse).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const APP = PLATFORM.platformUrl;
const PASSWORD = 'Another-strong-pass-73'; // gitleaks:allow (ari's, identity.spec.ts)
const UNA = 'una@example.com'; // A only
const UGO = 'ugo@example.com'; // B, and an agent of A

function sql(query: string, tenant?: string): string {
    const opts = tenant ? `PGOPTIONS="-c app.tenant_id=${tenant}" ` : '';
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
            `${opts}psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"`,
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

let idA = '';
let idB = '';

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    sql(`
        INSERT INTO tenants (slug, name, plan_key) VALUES
            ('shared-a', 'Shared A E2E', 'growth'), ('shared-b', 'Shared B E2E', 'growth'),
            ('delta', 'Delta E2E', 'growth')
        ON CONFLICT (slug) DO NOTHING;
        -- delta had a sub-domain before (an older plan): kept, not served.
        INSERT INTO tenant_domains (tenant_id, hostname, kind, verified_at, is_primary)
        SELECT id, 'delta.${PLATFORM.baseDomain}', 'subdomain', now(), true FROM tenants WHERE slug = 'delta'
        ON CONFLICT (hostname) DO NOTHING;
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT e, n, password_hash, now() FROM users,
            (VALUES ('${UNA}', 'Una Alpha'), ('${UGO}', 'Ugo Beta')) AS v(e, n)
        WHERE email = 'ari@example.com'
        ON CONFLICT (email) DO NOTHING;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE (t.slug, u.email, r.key) IN (('shared-a', '${UNA}', 'owner'), ('shared-b', '${UGO}', 'owner'),
                                           ('shared-a', '${UGO}', 'agent'))
        ON CONFLICT DO NOTHING;`);
    idA = sql(`SELECT id FROM tenants WHERE slug = 'shared-a'`);
    idB = sql(`SELECT id FROM tenants WHERE slug = 'shared-b'`);
    sql(
        `INSERT INTO contacts (phone_e164, name) VALUES ('+905550001001', 'Only In Alpha') ON CONFLICT DO NOTHING;`,
        idA,
    );
    sql(
        `INSERT INTO contacts (phone_e164, name) VALUES ('+905550001001', 'Only In Beta') ON CONFLICT DO NOTHING;`,
        idB,
    );
});

async function signIn(page: Page, email: string, url = APP + '/login') {
    await page.goto(url);
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).not.toHaveURL(/\/login/);
    expect(new URL(page.url()).origin).toBe(APP);
}

async function contactsOf(page: Page) {
    await page.goto(APP + '/contacts');
    await expect(
        page.getByRole('heading', { name: 'Contacts', exact: true }),
    ).toBeVisible();
}

async function fresh(browser: Browser) {
    const ctx = await browser.newContext();
    return { ctx, page: await ctx.newPage() };
}

test('two companies on the shared host see only their own data', async ({
    browser,
}) => {
    const a = await fresh(browser);
    const b = await fresh(browser);
    await signIn(a.page, UNA);
    // Ugo is in both: the link of B opens B.
    await signIn(b.page, UGO, `${APP}/login?workspace=${idB}`);
    await contactsOf(a.page);
    await expect(a.page.getByText('Only In Alpha')).toBeVisible();
    await expect(a.page.getByText('Only In Beta')).toHaveCount(0);
    await contactsOf(b.page);
    await expect(b.page.getByText('Only In Beta')).toBeVisible();
    await expect(b.page.getByText('Only In Alpha')).toHaveCount(0);

    // The session cookie is host-only: it never goes to another address.
    const cookies = (await a.ctx.cookies(APP)).filter((c) =>
        /messora_session/.test(c.name),
    );
    expect(cookies).toHaveLength(1);
    expect(cookies[0]!.domain).toBe(new URL(APP).hostname);
    expect(
        await a.ctx.cookies(`http://localhost:${new URL(APP).port}`),
    ).toEqual(
        expect.not.arrayContaining([
            expect.objectContaining({ name: cookies[0]!.name }),
        ]),
    );

    // A link naming B does not move A's session into B (Una is no member).
    await a.page.goto(`${APP}/contacts?workspace=${idB}`);
    await expect(a.page.getByText('Only In Alpha')).toBeVisible();
    await expect(a.page.getByText('Only In Beta')).toHaveCount(0);
    await a.ctx.close();
    await b.ctx.close();
});

test('a person in both companies switches between them on the shared host', async ({
    browser,
}) => {
    const { ctx, page } = await fresh(browser);
    await signIn(page, UGO);
    await page.goto(APP + '/select-workspace');
    await page.getByRole('button', { name: /Shared A E2E/ }).click();
    await expect(page).not.toHaveURL(/select-workspace/);
    expect(new URL(page.url()).origin).toBe(APP);
    await contactsOf(page);
    await expect(page.getByText('Only In Alpha')).toBeVisible();
    await expect(page.getByText('Only In Beta')).toHaveCount(0);
    // An e-mail link of B opens B again.
    await page.goto(`${APP}/contacts?workspace=${idB}`);
    await expect(page.getByText('Only In Beta')).toBeVisible();
    await expect(page.getByText('Only In Alpha')).toHaveCount(0);
    expect(new URL(page.url()).search).toBe('');
    await ctx.close();
});

test("a Growth company's sub-domain sends the browser to the shared host", async ({
    page,
}) => {
    const res = await page.goto(
        workspaceUrl('delta') + '/login?next=%2Fbilling',
    );
    expect(res?.ok()).toBe(true);
    expect(page.url()).toBe(APP + '/login?next=%2Fbilling');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    // The API at that address names the shared host.
    const api = await page.request.get(
        workspaceUrl('delta') + '/api/v1/auth/capabilities',
    );
    expect(api.status()).toBe(404);
    const body = (await api.json()) as {
        error: { code: string; details: { message: string }[] };
    };
    expect(body.error.code).toBe('TENANT_HOST_NOT_IN_PLAN');
    expect(body.error.details[0]!.message).toBe(APP);
});
