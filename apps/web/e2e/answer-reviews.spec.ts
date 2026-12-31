import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';
import { totp } from './totp';

/**
 * The reviews of the team's answers (docs/ANSWER_REVIEWS.md): hidden until the
 * platform and the company switch them on, the member's own list, "I
 * disagree" with a person's decision, topics without names. The reviews
 * themselves are written straight into the database (the Go tests cover how
 * the AI makes them). E2E_SHOTS=<dir> keeps screenshots.
 */
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const RUN = Date.now().toString(36);
const digits = Date.now().toString().slice(-6);
const PASSWORD = 'Review-an-answer-first-61';
const NAV = 'Answer reviews';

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

type Person = { context: BrowserContext; page: Page; id: string };
let owner: Person;
let manager: Person;
let agent: Person;
let admin: Page;
let number = '';

const shot = (page: Page, name: string) =>
    SHOTS
        ? page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
        : undefined;

const nav = (page: Page) =>
    page
        .locator('[data-sidebar="sidebar"]')
        .getByRole('link', { name: NAV, exact: true });

/** The agent's answer to customer n, with its review. */
function reviewed(n: number, name: string): string {
    const conversation = sql(`
        WITH c AS (INSERT INTO contacts (phone_e164, profile_name) VALUES ('+90555${digits}${n}', '${name}') RETURNING id)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_at, last_inbound_at)
        SELECT id, '${number}', now(), now() FROM c RETURNING id;`);
    sql(`WITH q AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                    SELECT phone_number_id, contact_id, 'inbound', 'ar-${RUN}-${n}', 'text', 'Kargo ücreti ne kadar?', 'received', 'webhook'
                    FROM conversations WHERE id = '${conversation}'),
         m AS (INSERT INTO messages (phone_number_id, contact_id, direction, type, body, status, source, sent_by, created_by)
               SELECT phone_number_id, contact_id, 'outbound', 'text', 'Merhaba, siparişiniz iki günde elinizde olur.', 'sent', 'panel', 'user', '${agent.id}'
               FROM conversations WHERE id = '${conversation}' RETURNING id)
         INSERT INTO answer_reviews (conversation_id, message_id, user_id, answered_at, status, topic, helped, helped_reason, tone, tone_reason,
             facts, facts_reason, facts_sources, suggestion)
         SELECT '${conversation}', id, '${agent.id}', now(), 'open', 'price', 'partly', 'The answer names the delivery time but not the price.',
             'fits', 'Short and polite.', 'contradicts', 'The source says three days, the answer says two.', '{Delivery and returns}',
             'Add the delivery price.' FROM m;`);
    return conversation;
}

test.beforeAll(async ({ browser }) => {
    number = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('Reviews ${RUN}', '7${digits}1', '\\x00', 'active') RETURNING id)
        INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
        SELECT id, '7${digits}2', '+1 555 ${digits}', 'Reviews ${RUN}' FROM a RETURNING id;`);
    const join = async (role: string, name: string): Promise<Person> => {
        const email = `${role}+${RUN}@example.com`;
        const token = `msi_${randomBytes(32).toString('base64url')}`;
        sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
             SELECT '${email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
             FROM roles WHERE key = '${role}';`);
        const context = await browser.newContext({
            viewport: { width: 1440, height: 900 },
            deviceScaleFactor: 2,
        });
        const page = await context.newPage();
        await page.goto(`/invite?token=${token}`);
        await page.getByLabel('Your name').fill(name);
        await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
        await page.getByRole('button', { name: 'Join' }).click();
        if (role === 'admin') {
            await page.getByRole('button', { name: 'Set up now' }).click();
            const secret = await page.locator('code.break-all').innerText();
            await page
                .getByLabel('Code from the app')
                .fill(totp(secret.trim()));
            await page.getByRole('button', { name: 'Turn on' }).click();
            await page.getByRole('button', { name: 'I saved them' }).click();
        }
        await expect(page.getByTestId('user-menu')).toBeVisible();
        const id = sql(`SELECT id FROM users WHERE email = '${email}'`);
        return { context, page, id };
    };
    owner = await join('admin', 'Deniz Örnek');
    manager = await join('manager', 'Selin Örnek');
    agent = await join('agent', 'Ali Örnek');
    admin = await (await browser.newContext()).newPage();
    await signInAdmin(admin);
});

test.afterAll(async () => {
    sql(`DELETE FROM contacts WHERE phone_e164 LIKE '+90555${digits}%';
         DELETE FROM answer_review_settings;
         DELETE FROM answer_review_notices;
         DELETE FROM platform_settings WHERE key = 'answer_reviews';
         UPDATE whatsapp_accounts SET status = 'disabled' WHERE waba_id = '7${digits}1';
         DELETE FROM users WHERE email LIKE '%+${RUN}@example.com';`);
    for (const p of [owner, manager, agent]) await p?.context.close();
    await admin?.context().close();
});

test('nobody reads of the reviews until the platform has them', async () => {
    for (const { page } of [owner, manager, agent]) {
        await page.goto('/account/profile');
        await expect(page.getByTestId('user-menu')).toBeVisible();
        await expect(nav(page)).toHaveCount(0);
        const r = await page.goto('/answer-reviews');
        expect(r?.status()).toBe(404);
    }
    await admin.goto(`${PLATFORM.adminUrl}/settings/answer-reviews`);
    const card = admin.getByTestId('answer-reviews-switch');
    await expect(card).toContainText('Off');
    await expect(card).toContainText('Get legal advice first');
    await admin.getByTestId('answer-reviews-toggle').click();
    const dialog = admin.getByRole('dialog');
    await dialog.getByRole('textbox').fill('Browser test');
    await dialog.getByRole('button', { name: 'Switch on' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(card).toContainText('On');
    await shot(admin, 'answer-reviews-platform');
});

test('the company switches them on, and is told that the text is a draft', async () => {
    const { page } = owner;
    await page.goto('/answer-reviews?view=settings');
    const on = page.getByLabel('Review the team’s answers');
    const managers = page.getByLabel('Show managers topics');
    await expect(on).not.toBeChecked();
    await expect(managers).toBeDisabled();
    // The team reads nothing of it yet.
    await agent.page.goto('/account/profile');
    await expect(nav(agent.page)).toHaveCount(0);
    await on.click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('The text below is a draft');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(on).not.toBeChecked();
    await on.click();
    await dialog.getByRole('button', { name: 'Switch on' }).click();
    await expect(on).toBeChecked();
    await expect(managers).not.toBeChecked();
    await shot(page, 'answer-reviews-settings');
    await agent.page.reload();
    await expect(nav(agent.page)).toBeVisible();
    await nav(agent.page).click();
    const about = agent.page.getByTestId('answer-reviews-about');
    await expect(about).toContainText('Kept for 90 days');
    await expect(about).toContainText('only the writer');
    await expect(agent.page.getByText('No reviews yet')).toBeVisible();
});

test('the member reads their own reviews first, and disagrees', async () => {
    reviewed(1, 'Ayşe Müşteri');
    reviewed(2, 'Mehmet Müşteri');
    await manager.page.goto('/answer-reviews');
    await expect(manager.page.getByTestId('answer-review')).toHaveCount(0);
    await manager.page.goto('/answer-reviews?view=objections');
    await expect(manager.page.getByText('No objection waits')).toBeVisible();
    const { page } = agent;
    await page.goto('/answer-reviews');
    const cards = page.getByTestId('answer-review');
    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toContainText('Partly answered');
    await expect(cards.first()).toContainText('Source: Delivery and returns');
    await shot(page, 'answer-reviews-mine');
    await expect
        .poll(() =>
            sql(
                `SELECT count(*) FROM answer_reviews WHERE user_id = '${agent.id}' AND seen_at IS NOT NULL`,
            ),
        )
        .toBe('2');
    await cards.first().getByRole('button', { name: 'I disagree' }).click();
    await page.getByLabel('Your reason').fill('I told the price on the phone.');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(cards.first()).toHaveAttribute('data-status', 'objected');
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Download my data' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('answer-reviews.json');
});

test('a person decides, and an accepted objection removes the review', async () => {
    const { page } = manager;
    await page.goto('/answer-reviews?view=objections');
    const card = page.getByTestId('answer-review');
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('I told the price on the phone.');
    // Nothing on the page says whose review it is.
    await expect(page.getByRole('main')).not.toContainText('Ali Örnek');
    await shot(page, 'answer-reviews-objection');
    await page.getByRole('button', { name: 'Agree and remove' }).click();
    await expect(page.getByText('No objection waits')).toBeVisible();
    await agent.page.goto('/answer-reviews');
    await expect(agent.page.getByTestId('answer-review')).toHaveCount(1);
});

test('managers see topics after the second switch, without names', async () => {
    await manager.page.goto('/answer-reviews?view=topics');
    await expect(manager.page.getByText('Topics are off.')).toBeVisible();
    await owner.page.goto('/answer-reviews?view=settings');
    await owner.page.getByLabel('Show managers topics').click();
    await owner.page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Switch on' })
        .click();
    await expect(owner.page.getByLabel('Show managers topics')).toBeChecked();
    for (const [n, name] of [
        [3, 'Zeynep Müşteri'],
        [4, 'Can Müşteri'],
        [5, 'Ece Müşteri'],
    ] as const)
        reviewed(n, name);
    await manager.page.reload();
    await expect(manager.page.getByText('No topic yet')).toBeVisible();
    await agent.page.goto('/answer-reviews');
    await expect(agent.page.getByTestId('answer-review')).toHaveCount(4);
    await expect
        .poll(() =>
            sql(
                `SELECT count(*) FROM answer_reviews WHERE user_id = '${agent.id}' AND seen_at IS NULL AND status = 'open'`,
            ),
        )
        .toBe('0');
    await manager.page.reload();
    const topics = manager.page.getByTestId('answer-review-topic');
    await expect(topics).toHaveCount(2);
    await expect(topics.first()).toContainText('3 conversations');
    await expect(manager.page.getByRole('main')).toContainText(
        'Price: a part of the question stays open',
    );
    await expect(manager.page.getByRole('main')).not.toContainText('Ali Örnek');
    await shot(manager.page, 'answer-reviews-topics');
});

test('switched off, the member still reads what is kept', async () => {
    const { page } = owner;
    await page.goto('/answer-reviews?view=settings');
    await page.getByLabel('Review the team’s answers').click();
    await expect(
        page.getByLabel('Review the team’s answers'),
    ).not.toBeChecked();
    await agent.page.goto('/answer-reviews');
    await expect(
        agent.page.getByText('Answers are not reviewed any more.'),
    ).toBeVisible();
    await expect(agent.page.getByTestId('answer-review')).toHaveCount(4);
    await manager.page.goto('/account/profile');
    await expect(nav(manager.page)).toHaveCount(0);
});
