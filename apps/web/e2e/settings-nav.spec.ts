import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM } from './platform';
import { homeHeading } from './regexp';
import { translatePage } from './translated';

/**
 * The settings area's own navigation (rail, mobile
 * select), the old addresses that moved under /settings, the unsaved
 * changes guard, the sector guide page, and a module outside the plan:
 * a lock in the sidebar, the feature intro with the plans that include
 * it, and the same intro full page at the module's address. Needs
 * identity.spec.ts first (the users below reuse its password hash; the
 * wizard there chose the sector).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const PASSWORD = 'Another-strong-pass-73';
const USER = { email: 'sol@example.com', name: 'Sol Settings' };
const LOCKED = { email: 'luz@example.com', name: 'Luz Locked' };
const PERMISSIONS = [
    'settings.read',
    'settings.update',
    'users.manage',
    'api_keys.manage',
    'webhooks.manage',
    'audit.read',
    'channels.read',
    'templates.read',
    'automations.read',
    'ai.read',
];
const TENANT1 = '00000000-0000-0000-0000-000000000001';

function sql(query: string, tenant = TENANT1): string {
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
            `PGOPTIONS="-c app.tenant_id=${tenant}" psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"`,
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

/**
 * A user in tenant (password of ari): a role of PERMISSIONS, or the
 * workspace owner.
 */
function member(email: string, name: string, tenant: string, owner = false) {
    const role = owner
        ? `r AS (SELECT id FROM roles WHERE key = 'owner'),`
        : `r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_settings', 'Settings (E2E)', 25)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['${PERMISSIONS.join("','")}']) k ON CONFLICT DO NOTHING),`;
    sql(
        `
        WITH ${role}
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${email}', '${name}', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`,
        tenant,
    );
}

async function signIn(page: Page, email: string, first: string, base = '') {
    await page.goto(base + '/login');
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).not.toHaveURL(/\/login/);
    // An owner's first sign-in opens the setup; on to the panel.
    await page.goto(new URL('/', page.url()).href);
    await expect(
        page.getByRole('heading', { name: homeHeading(first) }),
    ).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

let betaId = '';

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    member(USER.email, USER.name, TENANT1);
    betaId = sql(`SELECT id FROM tenants WHERE slug = 'beta'`);
    expect(betaId).toMatch(/^[0-9a-f-]{36}$/);
});

test.afterAll(() => {
    // beta goes back to Enterprise (tenant-hosts.spec.ts visits its address).
    if (betaId)
        sql(`UPDATE tenants SET plan_key = 'enterprise' WHERE slug = 'beta'`);
});

test('settings have their own grouped navigation', async ({ page }) => {
    await signIn(page, USER.email, 'Sol');
    await page.goto('/settings');
    const rail = page.getByTestId('settings-nav');
    for (const group of [
        'Company',
        'Plan and billing',
        'WhatsApp',
        'Messaging',
        'Ora',
        'Integrations',
        'Records and data',
    ])
        await expect(rail.getByText(group, { exact: true })).toBeVisible();
    await expect(page.locator('main h1').first()).toHaveText(
        'Company settings',
    );
    await expect(
        rail.getByRole('link', { name: 'Company settings' }),
    ).toHaveAttribute('aria-current', 'page');
    // Language, time, region and the sign-in rules are on the same page.
    await expect(page.locator('#regional [data-flag="tr"]')).toBeVisible();
    await expect(page.locator('#security')).toBeVisible();

    await rail.getByRole('link', { name: 'Team and roles' }).click();
    await expect(page).toHaveURL(/\/settings\/team$/);
    await rail.getByRole('link', { name: 'Audit log' }).click();
    await expect(page).toHaveURL(/\/settings\/audit-log$/);

    // Unsaved changes: leaving asks first.
    await page.goto('/settings');
    await page.getByLabel('Organisation name').fill('Unsaved Org');
    await rail.getByRole('link', { name: 'Plan and usage' }).click();
    const ask = page.getByRole('alertdialog');
    await expect(ask.getByText('Leave without saving?')).toBeVisible();
    await ask.getByRole('button', { name: 'Stay on this page' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await rail.getByRole('link', { name: 'Plan and usage' }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Leave without saving' })
        .click();
    await expect(page).toHaveURL(/\/settings\/plan$/);

    // Narrow screens: a select instead of the rail.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(rail).toBeHidden();
    await page.getByTestId('settings-nav-select').click();
    await page.getByRole('option', { name: 'Webhooks' }).click();
    await expect(page).toHaveURL(/\/settings\/webhooks$/);
});

test('old addresses redirect to their place under /settings', async ({
    page,
    request,
}) => {
    for (const [from, to] of [
        ['/users', '/settings/team'],
        ['/api-keys', '/settings/api-keys'],
        ['/audit', '/settings/audit-log'],
        ['/channels', '/settings/phone-numbers'],
        ['/system/failed-jobs', '/settings/failed-jobs'],
        ['/settings/regional', '/settings'],
        ['/settings/security', '/settings'],
        ['/settings/library', '/library'],
        ['/settings/ai/providers', '/settings/ai'],
    ] as const) {
        const res = await request.get(from + '?x=1', { maxRedirects: 0 });
        expect(res.status(), from).toBe(308);
        expect(new URL(res.headers()['location']!, 'http://h').pathname).toBe(
            to,
        );
        expect(res.headers()['location']).toContain('x=1');
    }
    await signIn(page, USER.email, 'Sol');
    await page.goto('/users');
    await expect(page).toHaveURL(/\/settings\/team$/);
    await expect(page.locator('main h1').first()).toBeVisible();
});

test('the sector guide is available from the dashboard', async ({ page }) => {
    await signIn(page, USER.email, 'Sol');
    // The sidebar has no lock on tenant #1 (Enterprise).
    await expect(page.locator('[data-locked]')).toHaveCount(0);
    await page.goto('/recommendations');
    await expect(page.locator('main h1').first()).toHaveText(
        'Suggestions for your sector',
    );
    // identity.spec.ts chose Healthcare and clinics in the wizard.
    await expect(page.getByTestId('sector-health')).toHaveAttribute(
        'aria-checked',
        'true',
    );
    await expect(
        page.getByTestId('sector-guide').getByText('appointment_reminder'),
    ).toBeVisible();
    await page.getByTestId('sector-retail').click();
    await expect(
        page.getByTestId('sector-guide').getByText('item_ready'),
    ).toBeVisible();
    await page.getByTestId('sector-health').click();
});

test('a module outside the plan shows a lock and its intro', async ({
    page,
}) => {
    test.skip(!PLATFORM.platformUrl, 'needs the shared app host');
    // beta on Starter: no AI assistant and no API keys (public_api).
    sql(`UPDATE tenants SET plan_key = 'starter' WHERE slug = 'beta'`);
    member(LOCKED.email, LOCKED.name, betaId, true);
    await signIn(page, LOCKED.email, 'Luz', PLATFORM.platformUrl);
    // Plans are cached for 30 seconds per company.
    const lock = page
        .locator('[data-sidebar="sidebar"]')
        .locator('[data-locked="ai_assistant"]');
    await expect
        .poll(
            async () => {
                await page.reload();
                return lock.count();
            },
            { timeout: 60_000, intervals: [5_000] },
        )
        .toBeGreaterThan(0);
    await lock.first().click();
    // The menu opens the intro over the page.
    await expect(
        page
            .getByRole('dialog')
            .getByTestId('feature-intro')
            .getByTestId('feature-intro-plans'),
    ).toBeVisible();

    // The address of a settings page: the same intro, full page.
    await page.goto(PLATFORM.platformUrl + '/settings/api-keys');
    const intro = page.getByTestId('feature-intro');
    await expect(
        page.getByRole('heading', { level: 1, name: 'API access' }),
    ).toBeVisible();
    await expect(intro.getByTestId('feature-intro-plans')).toContainText(
        'Growth',
    );
    await expect(
        intro.getByRole('link', { name: 'Learn more' }),
    ).toHaveAttribute(
        'href',
        'https://messora.tech/en/features/api-and-webhooks',
    );
    // The public API is a Market extension: installed in beta, but the
    // Starter plan does not include it, so the way out is the Market.
    await expect(intro.getByTestId('feature-intro-market')).toContainText(
        /plan does not include/,
    );
    await expect(
        intro.getByRole('link', { name: 'Get it in the Market' }),
    ).toHaveAttribute('href', '/market/public-api');

    // The rail shows the lock too.
    await expect(
        page.getByTestId('settings-nav').locator('[data-locked="public_api"]'),
    ).toBeVisible();

    // The wizard on a plan without the company's own SMTP server: no
    // e-mail step (three steps), the sector after the number.
    await page.goto(PLATFORM.platformUrl + '/welcome');
    const steps = page.getByRole('navigation', { name: /Step \d of 3/ });
    await expect(steps.getByRole('button')).toHaveCount(3);
    await expect(steps.getByRole('button', { name: 'E-mail' })).toHaveCount(0);
    await steps.getByRole('button', { name: 'Sector' }).click();
    await expect(
        page.getByRole('heading', { name: 'Your sector' }),
    ).toBeVisible();
    for (const s of [
        'ecommerce',
        'retail',
        'health',
        'education',
        'travel',
        'realestate',
        'services',
        'other',
    ])
        await expect(page.getByTestId(`sector-${s}`)).toBeVisible();
    await expect(
        page.getByRole('navigation', { name: 'Step 2 of 3' }),
    ).toBeVisible();
});

test('the setup works while the browser translates the page', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    member(LOCKED.email, LOCKED.name, betaId, true);
    await signIn(page, LOCKED.email, 'Luz', PLATFORM.platformUrl);
    await page.goto(PLATFORM.platformUrl + '/welcome');
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText('Connect your WhatsApp number');

    // The spinner goes in front of the button's text.
    await translatePage(page);
    await page.getByRole('button', { name: '[Skip for now]' }).click();
    await expect(heading).toHaveText('Your sector');

    // A new label takes the place of the translated one.
    await translatePage(page);
    await page.getByTestId('sector-services').click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(heading).toHaveText('Invite your team');

    // The chosen value replaces the text in the list's button.
    await translatePage(page);
    const role = page.getByRole('combobox', { name: 'Role' });
    await role.click();
    await page.getByRole('option', { name: 'Manager' }).click();
    await expect(role).toHaveText('Manager');
    expect(errors, 'browser errors').toEqual([]);
});
