import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * The operations pages of the platform admin panel: "Today" (what waits,
 * the system line), system
 * health, the status page's incidents (a published incident reaches the
 * public GET /api/v1/status), alert settings with a test alert, and the
 * grouped errors. Runs after identity.spec.ts (the admin's second factor).
 * Screenshots (light and dark) go to P12_SCREENS.
 */

const RUN = Date.now().toString(36);
const SCREENS = process.env.P12_SCREENS ?? 'test-results/p12-status';
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';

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

test.describe.configure({ mode: 'serial' });

async function shoot(page: Page, name: string) {
    for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.waitForTimeout(300);
        await page.screenshot({
            path: `${SCREENS}/${name}-${scheme}.png`,
            fullPage: true,
        });
    }
    await page.emulateMedia({ colorScheme: 'light' });
}

/** The public status through the browser (*.localhost resolves there). */
async function publicStatus(page: Page) {
    const res = await page.goto(PLATFORM.platformUrl + '/api/v1/status');
    expect(res?.status()).toBe(200);
    return (await res!.json()) as {
        status: string;
        components: { key: string; status: string }[];
        incidents: { title: { en: string } }[];
    };
}

test('Today lists the tickets assigned to me and no system problem', async ({
    page,
}) => {
    // An open ticket of the default workspace, assigned to this admin.
    const id = sql(`
        INSERT INTO support_tickets (category, subject, description, assignee_id)
        SELECT 'bug', 'E2E my ticket ${RUN}', 'Assigned to the admin.', id
        FROM users WHERE email = '${PLATFORM.email}' RETURNING id;`);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    try {
        await signInAdmin(page, { email: PLATFORM.email });
        await expect(page.getByTestId('admin-home-heading')).toHaveText(
            'Today',
        );
        await expect(
            page.getByTestId('admin-attention').getByRole('heading'),
        ).toHaveText(/^\d+ things? (is|are) waiting for you$/);
        // The figures compare with the period before; both are in the address.
        const messages = page.getByTestId('kpi-messages');
        await expect(messages.getByTestId('value')).toHaveText(/^[\d.,]+$/);
        await page.getByTestId('period-button').click();
        await page.getByTestId('period-7d').click();
        await expect(page).toHaveURL(/period=7d/);
        await page.getByTestId('period-compare').click();
        await expect(page).toHaveURL(/compare=off/);
        await expect(messages).not.toContainText(/before/i);
        // Open errors of other specs may rank above it: no position asserted.
        const mine = page.getByTestId('attention-row').filter({
            has: page.locator('a[href*="/tickets?assignee=me"]'),
        });
        await expect(mine).toHaveCount(1);
        await expect(mine).toContainText('Open tickets assigned to you');
        // The worker's and scheduler's checks may report a moment late.
        await expect(async () => {
            await page.reload();
            // The stack has no backup probe: that takes the calm line's place.
            await expect(page.getByTestId('overview-setup')).toBeVisible({
                timeout: 2_000,
            });
            await expect(
                page.locator(
                    '[data-testid="overview-system"][data-state="down"]',
                ),
            ).toHaveCount(0, { timeout: 1_000 });
        }).toPass({ timeout: 90_000, intervals: [2_000, 5_000, 10_000] });
        await shoot(page, 'admin-today');

        await mine.getByRole('link', { name: 'Open tickets' }).click();
        await expect(page).toHaveURL(/\/tickets\?assignee=me/);
    } finally {
        sql(`DELETE FROM support_tickets WHERE id = '${id}';`);
    }
});

test('system health shows the components, queues and the monitor', async ({
    page,
}) => {
    await signInAdmin(page);
    await page.getByRole('link', { name: 'System status' }).click();
    const health = page.getByTestId('system-health');
    await expect(health).toBeVisible();
    for (const c of ['postgres', 'redis', 'worker', 'centrifugo']) {
        await expect(page.getByTestId(`health-component-${c}`)).toBeVisible();
    }
    await expect(page.getByTestId('health-queue-critical')).toBeVisible();
    // The monitor runs every minute from the worker: its probes appear.
    await expect(async () => {
        await page.reload();
        await expect(page.getByTestId('probes')).toBeVisible({
            timeout: 1_000,
        });
    }).toPass({ timeout: 120_000, intervals: [2_000, 5_000, 10_000] });
    await expect(page.getByTestId('public-component-app')).toBeVisible();
    await shoot(page, 'admin-system-health');
});

test('a published incident is on the public status', async ({ page }) => {
    const title = `E2E incident ${RUN}`;
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/status-incidents');
    await page.getByRole('button', { name: 'New incident' }).click();
    const dialog = page.getByRole('dialog');
    // Choosing a service writes the texts; typing over them wins.
    await dialog.getByTestId('component-api').click();
    await expect(dialog.getByLabel('Title (English)')).toHaveValue(
        'API: slow performance',
    );
    await dialog.getByTestId('impact-partial_outage').click();
    await expect(dialog.getByLabel('Title (English)')).toHaveValue(
        'API: partial outage',
    );
    await dialog.getByLabel('Title (Turkish)').fill(`E2E olayı ${RUN}`);
    await dialog.getByLabel('Title (English)').fill(title);
    await dialog
        .getByLabel('Message (Turkish)')
        .fill('API yanıtlarında gecikme inceleniyor.');
    await dialog
        .getByLabel('Message (English)')
        .fill('We are looking into slow API responses.');
    await dialog.getByRole('button', { name: 'Save as draft' }).click();
    await expect(dialog).toBeHidden();

    const card = page.getByTestId('incident').filter({ hasText: title });
    await expect(card).toBeVisible();
    await expect(card.getByTestId('draft')).toBeVisible();
    // A draft is not public.
    expect(
        (await publicStatus(page)).incidents.some((i) => i.title.en === title),
    ).toBe(false);

    await page.goto(PLATFORM.adminUrl + '/status-incidents');
    await shoot(page, 'admin-status-incidents');
    await card.getByRole('button', { name: 'Publish' }).click();
    await expect(card.getByTestId('draft')).toBeHidden();

    // Responses may be cached for 30 seconds.
    await expect(async () => {
        const s = await publicStatus(page);
        expect(s.incidents.some((i) => i.title.en === title)).toBe(true);
        expect(s.components.find((c) => c.key === 'api')?.status).not.toBe(
            'operational',
        );
    }).toPass({ timeout: 70_000, intervals: [2_000, 5_000, 10_000] });

    // Resolved and removed again, so later runs start clean.
    await page.goto(PLATFORM.adminUrl + '/status-incidents');
    await card.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button').last().click();
    await expect(card).toBeHidden();
});

test('alert settings are saved and a test alert reports its outcome', async ({
    page,
}) => {
    await signInAdmin(page);
    // Platform settings → Alerts (the settings' own navigation).
    await page.getByRole('link', { name: 'Platform settings' }).click();
    await page
        .getByTestId('settings-nav')
        .getByRole('link', { name: 'Alerts' })
        .click();
    await expect(page.getByTestId('alerts')).toBeVisible();
    const recipient = `ops-${RUN}@example.com`;
    await page.getByLabel('E-mail addresses').fill(recipient);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Alert settings saved.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('E-mail addresses')).toHaveValue(recipient);

    await page.getByLabel('Send to (empty: every recipient)').fill('');
    await page.getByRole('button', { name: 'Send test alert' }).click();
    await expect(page.getByText(/^Test alert: /)).toBeVisible();
    await expect(page.getByTestId('alert-outcome').first()).toBeVisible();
    await shoot(page, 'admin-alerts');
});

test('the errors page lists error groups', async ({ page }) => {
    await signInAdmin(page);
    await page.getByRole('link', { name: 'Errors', exact: true }).click();
    await expect(page.getByTestId('errors')).toBeVisible();
    const rows = page.getByTestId('error-row');
    if ((await rows.count()) > 0) {
        await rows.first().click();
        await expect(page.getByTestId('error-detail')).toBeVisible();
    }
    await shoot(page, 'admin-errors');
});
