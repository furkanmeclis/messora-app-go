import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { homeHeading } from './regexp';
import { totp } from './totp';

/**
 * Ready automations: Market content packs (category automation-recipes).
 * An admin opens "Ready-made automations" from the automations page and
 * lands on the Market's shelf filtered to them, installs a pack (privacy
 * declaration accepted, Turkish content) and opens the automation it added
 * on the canvas: disabled, steps on the canvas. A pack that needs a value
 * marks the step and keeps the automation from being turned on.
 *
 * Runs after identity.spec.ts (see playwright.config.ts); signs in as a
 * fresh admin invited straight through the database (installing from the
 * Market needs extensions.manage).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const RUN = Date.now().toString(36);
const ADMIN = {
    name: 'Pia Preset',
    email: `pia+${RUN}@example.com`,
    password: 'Ready-made-flows-42',
};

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
            // Rows written here belong to tenant #1, the stack's only tenant
            // (the tenant_id column defaults to the session's app.tenant_id).
            'PGOPTIONS="-c app.tenant_id=00000000-0000-0000-0000-000000000001" psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
const errors: string[] = [];
const installed: string[] = [];
const packs: string[] = [];

test.beforeAll(async ({ browser }) => {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${ADMIN.email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = 'admin';`);

    context = await browser.newContext({
        viewport: { width: 1680, height: 1050 },
    });
    page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(`/invite?token=${token}`);
    await expect(page.getByText('You were invited as Admin.')).toBeVisible();
    await page.getByLabel('Your name').fill(ADMIN.name);
    await page.getByLabel('Password', { exact: true }).fill(ADMIN.password);
    await page.getByRole('button', { name: 'Join' }).click();
    // Admins must use two-factor authentication: enrol first.
    await expect(page).toHaveURL(/\/account\/security\?enroll=1/);
    await page.getByRole('button', { name: 'Set up now' }).click();
    const secret = (await page.locator('code.break-all').innerText()).trim();
    await page.getByLabel('Code from the app').fill(totp(secret));
    await page.getByRole('button', { name: 'Turn on' }).click();
    await expect(page.locator('pre span')).toHaveCount(10);
    await page.getByRole('button', { name: 'I saved them' }).click();
    await page.goto('/');
    await expect(
        page.getByRole('heading', { name: homeHeading('Pia') }),
    ).toBeVisible();
});

test.afterAll(async () => {
    // Leave nothing that could react to later specs' events.
    if (installed.length) {
        sql(
            `DELETE FROM automations WHERE id IN (${installed.map((id) => `'${id}'`).join(', ')});`,
        );
    }
    if (packs.length) {
        sql(
            `DELETE FROM extension_installations WHERE extension_key IN (${packs.map((k) => `'${k}'`).join(', ')});`,
        );
    }
    await context?.close();
});

test.afterEach(() => {
    expect(errors, 'browser errors').toEqual([]);
});

const canvas = () => page.getByTestId('automation-canvas');
const node = (type: string) =>
    canvas().locator(`[data-testid="canvas-node"][data-step-type="${type}"]`);

/** Opens the Market's shelf of ready automations. */
async function openShelf(): Promise<void> {
    await page.goto('/market?category=automation-recipes');
    await expect(page).toHaveURL(/\/market\?category=automation-recipes$/);
    await expect(
        page
            .getByTestId('market-facets')
            .getByRole('button', { name: /Ready automations/ }),
    ).toHaveAttribute('aria-pressed', 'true');
}

/**
 * Installs a ready-automation pack from the shelf in Turkish and opens the
 * automation it added; returns its id.
 */
async function install(pack: string, item: string): Promise<string> {
    await openShelf();
    await page
        .locator(`[data-testid="extension-card"][data-extension-key="${pack}"]`)
        .click();
    await expect(page).toHaveURL(new RegExp(`/market/${pack}$`));
    await page.getByTestId('extension-install').click();
    await page.getByTestId('extension-content-language').click();
    await page.getByRole('option', { name: 'Türkçe' }).click();
    await page.getByTestId('extension-accept-privacy').click();
    await page.getByTestId('extension-install-confirm').click();
    packs.push(pack);
    const row = page.locator(
        `[data-testid="installed-item"][data-item-key="${item}"]`,
    );
    await row.getByRole('link').click();
    await expect(page).toHaveURL(/\/automations\/[0-9a-f-]{36}$/);
    const id = page.url().split('/').at(-1)!;
    installed.push(id);
    await expect(node('trigger')).toBeVisible();
    return id;
}

test('the shelf lists only the ready automations', async () => {
    await openShelf();
    const cards = page.getByTestId('extension-card');
    await expect(cards.first()).toBeVisible();
    for (const key of await cards.evaluateAll((els) =>
        els.map((e) => e.getAttribute('data-extension-key') ?? ''),
    ))
        expect(key).toMatch(/^automation-/);
    await expect(
        page.locator(
            '[data-testid="extension-card"][data-extension-key="automation-welcome"]',
        ),
    ).toBeVisible();
});

test('a pack is installed from the Market and opens on the canvas', async () => {
    const id = await install('automation-welcome', 'welcome');
    await expect(node('reply')).toBeVisible();
    await expect(node('add_tag')).toBeVisible();
    await expect(node('reply')).toContainText('Merhaba');
    // Installed disabled, as a normal automation.
    expect(sql(`SELECT active FROM automations WHERE id = '${id}';`)).toBe('f');
});

test('a pack that needs a value marks the step and cannot be enabled', async () => {
    await install('automation-positive', 'positive_feedback');
    await expect(node('assign').getByTestId('setup-badge')).toBeVisible();
    await expect(page.getByTestId('setup-list')).toBeVisible();
    await expect(page.locator('#automation-active')).toBeDisabled();
});

test('a package is one card and its parts are chosen on its page', async () => {
    await page.goto('/market');
    const card = (key: string) =>
        page.locator(
            `[data-testid="extension-card"][data-extension-key="${key}"]`,
        );
    await expect(
        card('departments').getByTestId('extension-parts'),
    ).toBeVisible();
    await expect(card('departments-notes')).toHaveCount(0);
    // A part's own address opens its package.
    await page.goto('/market/departments-notes');
    await expect(page).toHaveURL(/\/market\/departments$/);
    const part = (key: string) =>
        page.locator(
            `[data-testid="package-part"][data-extension-key="${key}"]`,
        );
    await expect(part('departments')).toBeVisible();
    await expect(part('departments-notes')).toBeVisible();
    await part('departments-notes').locator('summary').click();
    await expect(
        part('departments-notes').getByTestId('package-privacy'),
    ).toBeVisible();
});
