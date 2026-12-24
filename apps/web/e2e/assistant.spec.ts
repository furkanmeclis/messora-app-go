import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';
import { totp } from './totp';

/**
 * The in-panel AI assistant: the platform admin chooses
 * the assistant's model (the fake provider of the E2E stack), a member asks
 * in the side panel and the assistant answers with a read tool, a write
 * tool waits on an approval card and runs only after Approve (audited via
 * the assistant), a declined one never runs, chats are kept per member and
 * the platform admin sees the usage. Runs after identity.spec.ts.
 *
 * The fake provider calls a tool for a message "fake:tool:<name> <json>"
 * and quotes the tool's answer afterwards (apps/backend/internal/modules/ai/fake.go).
 * With E2E_SHOTS=<dir> it saves light/dark, desktop/mobile screenshots.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const RUN = Date.now().toString(36);
const digits = String(Date.now() % 1_000_000).padStart(6, '0');
const MEMBER = {
    name: 'Asya Asistan',
    email: `asya+${RUN}@example.com`,
    password: 'Helpful-answers-only-47',
};
const KNOWN = `Zeynep ${RUN}`;
const CREATED = `Kişi ${RUN}`;
const DECLINED = `Reddedilen ${RUN}`;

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

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
const errors: string[] = [];

test.beforeAll(async ({ browser }) => {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${MEMBER.email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = 'admin';
         INSERT INTO contacts (phone_e164, name) VALUES ('+9053277${digits}', '${KNOWN}');`);
    context = await browser.newContext();
    page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(`/invite?token=${token}`);
    await page.getByLabel('Your name').fill(MEMBER.name);
    await page.getByLabel('Password', { exact: true }).fill(MEMBER.password);
    await page.getByRole('button', { name: 'Join' }).click();
    await expect(page).toHaveURL(/\/account\/security\?enroll=1/);
    await page.getByRole('button', { name: 'Set up now' }).click();
    const secret = (await page.locator('code.break-all').innerText()).trim();
    await page.getByLabel('Code from the app').fill(totp(secret));
    await page.getByRole('button', { name: 'Turn on' }).click();
    await expect(page.locator('pre span')).toHaveCount(10);
    await page.getByRole('button', { name: 'I saved them' }).click();
});

test.afterAll(async () => {
    sql(`DELETE FROM settings WHERE key = 'ai';
         DELETE FROM contacts WHERE name IN ('${KNOWN}', '${CREATED}', '${DECLINED}');
         UPDATE platform_settings SET value = value - 'assistant_provider_id' - 'assistant_model' WHERE key = 'ai_platform';
         DELETE FROM platform_ai_providers WHERE kind = 'fake' AND name = 'Messora fake ${RUN}';`);
    await context?.close();
});

test.afterEach(() => {
    expect(errors, 'browser errors').toEqual([]);
});

test('the platform admin chooses the assistant model', async ({ browser }) => {
    const admin = await browser.newContext();
    const ap = await admin.newPage();
    await signInAdmin(ap);
    await ap.goto(PLATFORM.adminUrl + '/settings/ai');
    if (
        (await ap
            .getByTestId('ai-key-row')
            .filter({ hasText: 'Fake' })
            .count()) === 0
    ) {
        await ap.getByTestId('ai-key-add').click();
        const dialog = ap.getByRole('dialog');
        await dialog.getByLabel('Provider').click();
        await ap.getByRole('option', { name: 'Fake (tests)' }).click();
        await dialog.getByLabel('Name').fill(`Messora fake ${RUN}`);
        await dialog.getByLabel('API key').fill(`fake-assistant-${RUN}-key`);
        await dialog.getByRole('button', { name: 'Save' }).click();
        await expect(dialog).toHaveCount(0);
    }
    const card = ap.getByTestId('assistant-model-card');
    await card.getByLabel('Default key').click();
    await ap.getByRole('option', { name: /Fake/ }).first().click();
    await card.getByLabel('Model').click();
    await ap.getByRole('option', { name: 'fake-small' }).click();
    await card.getByRole('button', { name: 'Save' }).click();
    await expect(ap.getByText('AI settings saved.')).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await shoot(ap, 'admin-assistant-model');
    await admin.close();
    // AI on for the workspace (the switch every AI call obeys).
    sql(`INSERT INTO settings (key, value) VALUES ('ai', '{"enabled": true}')
         ON CONFLICT (tenant_id, key) DO UPDATE SET value = settings.value || '{"enabled": true}';`);
});

test('the assistant answers with a read tool in the side panel', async () => {
    await page.goto('/');
    await page.getByTestId('topbar-assistant').click();
    const sheet = page.getByTestId('assistant-sheet');
    await expect(sheet).toBeVisible();
    await expect(
        sheet.getByTestId('assistant-suggestion').first(),
    ).toBeVisible();
    await shoot(page, 'assistant-sheet-empty');
    await sheet
        .getByTestId('assistant-input')
        .fill(`fake:tool:search_contacts {"q":"${KNOWN}"}`);
    await sheet.getByTestId('assistant-send').click();
    const tool = sheet.locator(
        '[data-testid="assistant-tool"][data-tool="search_contacts"]',
    );
    await expect(tool).toHaveAttribute('data-state', 'done');
    const answer = sheet.getByTestId('assistant-message').last();
    await expect(answer).toContainText('Fake answer from the tools');
    await expect(answer).toContainText(KNOWN);
    await shoot(page, 'assistant-sheet-answer');

    // Pinned beside the page: the page is not covered, and the open chat
    // stays from page to page and after a reload.
    const heading = await page.locator('main h1').first().boundingBox();
    const panel = await sheet.boundingBox();
    expect(heading!.x + heading!.width).toBeLessThanOrEqual(panel!.x);
    await page
        .locator('[data-sidebar="sidebar"]')
        .getByRole('link', { name: 'Contacts' })
        .click();
    await expect(page).toHaveURL(/\/contacts$/);
    await expect(answer).toContainText(KNOWN);
    await page.reload();
    await expect(answer).toContainText(KNOWN);

    await sheet.getByTestId('assistant-close').click();
    await expect(sheet).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('topbar-assistant')).toBeVisible();
    await expect(sheet).toHaveCount(0);
});

test('a market question is answered from the market tools', async () => {
    await page.goto('/assistant');
    await expect(page.getByTestId('assistant-chat')).toBeVisible();
    await page.getByTestId('assistant-new').click();
    // The market pack brings its own suggestion ("Hangi eklentiler var?"
    // in Turkish); choosing it asks the question.
    const suggestion = page
        .getByTestId('assistant-suggestion')
        .filter({ hasText: 'Which extensions are there?' });
    await expect(suggestion).toBeVisible();
    await suggestion.click();
    await expect(
        page
            .getByTestId('assistant-user-message')
            .filter({ hasText: 'Which extensions are there?' }),
    ).toBeVisible();
    await expect(page.getByTestId('assistant-message')).toHaveCount(1);
    await expect(page.getByTestId('assistant-stop')).toHaveCount(0);
    // The fake model routes only "fake:tool:<name>" to a tool, not a
    // question in plain words: the market tool is asked for by name.
    const input = page.getByTestId('assistant-input');
    await input.fill('fake:tool:list_extensions {}');
    await input.press('Enter');
    const tool = page
        .locator('[data-testid="assistant-tool"][data-tool="list_extensions"]')
        .last();
    await expect(tool).toHaveAttribute('data-state', 'done');
    await expect(page.getByTestId('assistant-message').last()).toContainText(
        'Fake answer from the tools',
    );
});

test('a write tool runs only after approval, audited via the assistant', async () => {
    await page.goto('/assistant');
    await expect(page.getByTestId('assistant-chat')).toBeVisible();
    // The side panel's chat is in the history.
    await expect(page.getByTestId('assistant-thread-list')).toContainText(
        'fake:tool:search_contacts',
    );
    await page.getByTestId('assistant-new').click();
    const input = page.getByTestId('assistant-input');
    await input.fill(
        `fake:tool:create_contact {"phone":"+9053278${digits}","name":"${CREATED}"}`,
    );
    await input.press('Enter');
    const card = page
        .locator('[data-testid="assistant-tool"][data-tool="create_contact"]')
        .last();
    await expect(card).toHaveAttribute('data-state', 'pending');
    await expect(card.getByTestId('assistant-approval')).toBeVisible();
    // A card waiting for approval ends the message: no "Thinking…" under it.
    await expect(
        page.getByTestId('assistant-chat').getByText('Thinking…'),
    ).toHaveCount(0);
    expect(sql(`SELECT count(*) FROM contacts WHERE name = '${CREATED}'`)).toBe(
        '0',
    );
    await shoot(page, 'assistant-page-approval');

    await card.getByTestId('assistant-approve').click();
    await expect(card).toHaveAttribute('data-state', 'done');
    await expect(page.getByTestId('assistant-message').last()).toContainText(
        'create_contact',
    );
    expect(sql(`SELECT count(*) FROM contacts WHERE name = '${CREATED}'`)).toBe(
        '1',
    );
    expect(
        Number(
            sql(`SELECT count(*) FROM audit_logs WHERE via = 'assistant' AND action IN ('contact.create', 'assistant.tool_call')
                 AND occurred_at > now() - interval '10 minutes'`),
        ),
    ).toBeGreaterThanOrEqual(2);
    await shoot(page, 'assistant-page-approved');

    // A reload keeps the open chat, by its address.
    await expect(page).toHaveURL(/[?&]chat=/);
    await page.reload();
    await expect(card).toHaveAttribute('data-state', 'done');
    await expect(input).toBeEnabled();

    // Declined: nothing runs.
    await input.fill(
        `fake:tool:create_contact {"phone":"+9053279${digits}","name":"${DECLINED}"}`,
    );
    await input.press('Enter');
    const next = page
        .locator('[data-testid="assistant-tool"][data-tool="create_contact"]')
        .last();
    await expect(next).toHaveAttribute('data-state', 'pending');
    await next.getByTestId('assistant-deny').click();
    await expect(next).toHaveAttribute('data-state', 'denied');
    expect(
        sql(`SELECT count(*) FROM contacts WHERE name = '${DECLINED}'`),
    ).toBe('0');

    // The audit log page says it was the assistant.
    await page.goto('/settings/audit-log');
    await expect(page.getByTestId('audit-via-assistant').first()).toBeVisible();
});

test('mobile: the side panel fills the screen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/assistant');
    await expect(page.getByTestId('assistant-chat')).toBeVisible();
    await shoot(page, 'assistant-page-mobile');
    await page.goto('/');
    await page.getByTestId('topbar-assistant').click();
    const sheet = page.getByTestId('assistant-sheet');
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(380);
    await shoot(page, 'assistant-sheet-mobile');
    await page.setViewportSize({ width: 1280, height: 800 });
});

test('the platform admin sees the assistant usage', async ({ browser }) => {
    const admin = await browser.newContext();
    const ap = await admin.newPage();
    await signInAdmin(ap);
    await ap.goto(PLATFORM.adminUrl + '/assistant-usage');
    const row = ap.getByTestId('assistant-usage-row').first();
    await expect(row).toBeVisible();
    await expect(row).not.toContainText('fake:tool');
    await shoot(ap, 'admin-assistant-usage');
    await admin.close();
});
