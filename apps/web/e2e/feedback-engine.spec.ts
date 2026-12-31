import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';
import { homeHeading } from './regexp';

/**
 * The feedback engine (docs/SUPPORT.md "Feedback engine"): an admin turns it
 * on, a member gets a small invitation, works on with the form open beside
 * the page, keeps what was written from page to page, on a phone and in the
 * dark theme, allows the answer to be published and takes that back; the
 * admin reads the answer and sees the text under "Remove from the website".
 * Needs identity.spec.ts first. With E2E_SHOTS=<dir> it saves screenshots.
 */
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const USER = { email: 'finn@example.com', password: 'Another-strong-pass-73' };
const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
);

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

async function shoot(page: Page, name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(SHOTS, `${name}-${scheme}.png`) });
    }
    await page.emulateMedia({ colorScheme: 'light' });
}

test.beforeAll(() => {
    sql(`
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_feedback', 'Manager (E2E)', 25)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['settings.read', 'settings.update']) k ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at, created_at)
                   SELECT '${USER.email}', 'Finn Feedback', password_hash, now(), now() - interval '30 days' FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
    expect(
        sql(`SELECT count(*) FROM users WHERE email = '${USER.email}'`),
    ).toBe('1');
});

test.afterAll(() => {
    // Off again: the other specs' members are not asked.
    sql(`DELETE FROM platform_settings WHERE key = 'feedback'`);
});

test('an invitation, the form beside the page, and a permission taken back', async ({
    browser,
}) => {
    test.setTimeout(180_000);
    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    await signInAdmin(admin);
    // Everything is off at first. The API keeps the settings for 15 seconds,
    // so those of another spec may still stand for a moment.
    const switches = admin.getByTestId('feedback-switches').getByRole('switch');
    await expect(async () => {
        await admin.goto(PLATFORM.adminUrl + '/feedback/settings');
        await expect(switches).toHaveCount(8);
        for (const s of await switches.all())
            await expect(s).not.toBeChecked({ timeout: 500 });
    }).toPass({ timeout: 40_000 });
    for (const id of ['enabled', 'general', 'general-publish', 'module']) {
        const s = admin.getByTestId(`feedback-switch-${id}`);
        await expect(s).toBeEnabled();
        await s.click();
        await expect(s).toBeChecked();
    }
    await expect(switches.first()).toBeEnabled();
    await shoot(admin, 'admin-feedback-settings');

    const ctx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
    });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(USER.email);
    await page.getByLabel('Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Finn') }),
    ).toBeVisible();

    // A small card, never the form by itself.
    const invite = page.getByTestId('feedback-invite');
    await expect(invite).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('feedback-panel')).toHaveCount(0);
    await shoot(page, 'panel-feedback-invite');
    await invite.getByTestId('feedback-answer').click();
    const panel = page.getByTestId('feedback-panel');
    await expect(panel).toContainText('only to improve the product');
    await expect(panel).toContainText('admins do not see them');

    // Five asks what was hard, six does not.
    await panel.getByTestId('feedback-liked-0').fill('One place for all chats');
    await panel
        .getByTestId('feedback-score-0')
        .getByRole('radio', { name: '5' })
        .click();
    await expect(panel.getByTestId('feedback-struggle-0')).toBeVisible();
    await panel
        .getByTestId('feedback-score-0')
        .getByRole('radio', { name: '6' })
        .click();
    await expect(panel.getByTestId('feedback-struggle-0')).toHaveCount(0);

    // The permission starts unticked; ticked, the text is shown as it would be.
    const publish = panel.getByTestId('feedback-publish');
    await expect(publish.getByRole('checkbox')).not.toBeChecked();
    await publish.getByRole('checkbox').click();
    await expect(publish.getByTestId('feedback-publish-preview')).toContainText(
        'One place for all chats',
    );
    await publish.getByTestId('feedback-as-company').click();

    // A pasted picture, shown before it goes.
    await panel.getByTestId('feedback-wish-0').evaluate((el, b64) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const data = new DataTransfer();
        data.items.add(new File([bytes], 'image.png', { type: 'image/png' }));
        el.dispatchEvent(
            new ClipboardEvent('paste', { clipboardData: data, bubbles: true }),
        );
    }, PNG.toString('base64'));
    await expect(
        panel.getByTestId('support-pending').getByRole('listitem'),
    ).toHaveCount(1);
    await expect(panel).toContainText('no customer details are visible');
    await shoot(page, 'panel-feedback-form');

    // The page stays in use: go to another page and type there.
    await page
        .locator('[data-sidebar="sidebar"]')
        .getByRole('link', { name: 'Profile' })
        .click();
    await expect(page).toHaveURL(/\/account\/profile$/);
    const name = page.locator('#profile-name');
    await name.fill('Finn F.');
    await expect(name).toHaveValue('Finn F.');
    await expect(panel.getByTestId('feedback-liked-0')).toHaveValue(
        'One place for all chats',
    );
    // Unpinned it floats over the page, which gets its room back, and a click
    // beside it closes it; pinned again it stays.
    const right = () =>
        page
            .locator('#page')
            .evaluate((el) => Math.round(el.getBoundingClientRect().right));
    await expect.poll(right).toBeLessThan(1000);
    await panel.getByTestId('feedback-pin').click();
    await expect.poll(right).toBeGreaterThan(1300);
    await expect(panel).toBeVisible();
    await shoot(page, 'panel-feedback-unpinned');
    await page.locator('#profile-name').click();
    await expect(panel).toHaveCount(0);
    await page.getByTestId('help-menu').click();
    await page.getByTestId('feedback-forms-open').click();
    await panel.getByTestId('feedback-pin').click();
    await expect.poll(right).toBeLessThan(1000);
    // Closed, opened again, reloaded: still there.
    await panel.getByTestId('feedback-close').click();
    await expect(panel).toHaveCount(0);
    await page.reload();
    await page.getByTestId('help-menu').click();
    await page.getByTestId('feedback-forms-open').click();
    await expect(panel.getByTestId('feedback-liked-0')).toHaveValue(
        'One place for all chats',
    );
    // On a phone it covers the page and nothing sticks out.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(panel.getByTestId('feedback-send')).toBeVisible();
    expect(
        await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    await shoot(page, 'panel-feedback-phone');
    await page.setViewportSize({ width: 1440, height: 900 });
    await panel.getByTestId('feedback-send').click();
    await expect(panel.getByTestId('feedback-thanks')).toBeVisible();
    await panel.getByTestId('feedback-close').click();

    // The admin reads it and publishes the text.
    await admin.goto(PLATFORM.adminUrl + '/feedback/answers');
    const row = admin
        .getByTestId('feedback-answer-row')
        .filter({ hasText: 'One place for all chats' });
    await expect(row).toContainText('6 / 10');
    await shoot(admin, 'admin-feedback-answers');
    await admin.goto(PLATFORM.adminUrl + '/feedback/publications');
    const text = admin
        .getByTestId('feedback-publication-row')
        .filter({ hasText: 'One place for all chats' });
    await shoot(admin, 'admin-feedback-publications');
    await text.getByRole('button', { name: 'Mark published' }).click();
    await expect(text).toHaveCount(0);

    // Taken back in the account's settings, it waits to come off the site.
    await page.goto('/account/notifications');
    const mine = page
        .getByTestId('feedback-permission')
        .filter({ hasText: 'One place for all chats' });
    await expect(mine).toContainText('On the website');
    await shoot(page, 'panel-feedback-settings');
    await mine.getByRole('button', { name: 'Take back' }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Take back' })
        .click();
    await expect(mine).toContainText('being removed from the website');
    await admin.goto(
        PLATFORM.adminUrl + '/feedback/publications?state=to_remove',
    );
    await expect(text).toBeVisible();
    await text.getByRole('button', { name: 'Mark removed' }).click();
    await expect(text).toHaveCount(0);

    // Never: one question that may be skipped.
    await page.getByTestId('feedback-frequency').click();
    await page.getByRole('option', { name: 'Never' }).click();
    await page
        .getByTestId('feedback-why')
        .getByRole('button', { name: 'Skip' })
        .click();
    await expect(page.getByTestId('feedback-why')).toHaveCount(0);
    expect(errors, 'browser errors').toEqual([]);
    await adminCtx.close();
    await ctx.close();
});
