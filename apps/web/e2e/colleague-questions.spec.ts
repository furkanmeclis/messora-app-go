import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { dropFakePlatformAI, useFakePlatformAI } from './platform-ai';

/**
 * Asking a colleague (docs/ASSISTANT.md "Asking a colleague") and the status
 * without Departments: the badge and the card that never take the focus, the
 * answer in the asker's chat, the colleague who does not know, the switch.
 * The question itself is asked through the API, as Ora's approved tool does:
 * the fake provider calls no tools. E2E_SHOTS=<dir> keeps screenshots.
 */
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const RUN = Date.now().toString(36);
const PASSWORD = 'Ask-a-colleague-first-58';
const PROVIDER = `Fake colleague ${RUN}`;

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
let ali: Person;
let mehmet: Person;
let ayse = '';
let thread = '';

const shot = (page: Page, name: string) =>
    SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : undefined;

/** Ali's question as Ora sends it once he approved it. */
const asks = (question: string) =>
    sql(`WITH q AS (INSERT INTO colleague_questions (asker_id, colleague_id, thread_id, question, remind_at, expires_at)
         VALUES ('${ali.id}', '${mehmet.id}', '${thread}', '${question}', now() + interval '1 hour', now() + interval '4 hours') RETURNING id)
         INSERT INTO outbox_events (topic, payload)
         SELECT 'rt:user:${mehmet.id}',
             jsonb_build_object('type', 'colleague_question.updated', 'v', 1, 'id', gen_random_uuid(), 'ts', now(),
                 'question_id', id, 'status', 'waiting') FROM q;
         NOTIFY outbox;`);

test.beforeAll(async ({ browser }) => {
    await useFakePlatformAI(browser, PROVIDER);
    sql(`INSERT INTO settings (key, value) VALUES ('ai', '{"enabled": true}')
         ON CONFLICT (tenant_id, key) DO UPDATE SET value = settings.value || '{"enabled": true}';`);
    const join = async (name: string, email: string): Promise<Person> => {
        const token = `msi_${randomBytes(32).toString('base64url')}`;
        sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
             SELECT '${email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
             FROM roles WHERE key = 'agent';`);
        const context = await browser.newContext({
            viewport: { width: 1440, height: 900 },
            deviceScaleFactor: 2,
        });
        const page = await context.newPage();
        await page.goto(`/invite?token=${token}`);
        await page.getByLabel('Your name').fill(name);
        await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
        await page.getByRole('button', { name: 'Join' }).click();
        await expect(page.getByTestId('user-menu')).toBeVisible();
        const id = sql(`SELECT id FROM users WHERE email = '${email}'`);
        return { context, page, id };
    };
    ali = await join('Ali Örnek', `ali+${RUN}@example.com`);
    mehmet = await join('Mehmet Örnek', `mehmet+${RUN}@example.com`);
    const third = await join('Ayşe Örnek', `ayse+${RUN}@example.com`);
    ayse = third.id;
    await third.context.close();
    thread = sql(
        `INSERT INTO assistant_threads (user_id, title) VALUES ('${ali.id}', 'Ürün') RETURNING id`,
    );
    sql(`INSERT INTO assistant_messages (thread_id, role, parts) VALUES
         ('${thread}', 'user', '[{"type":"text","step":0,"text":"Mehmet''e sor: vitrin ne zaman gelir?"}]');
         INSERT INTO assistant_messages (thread_id, role, parts) VALUES
         ('${thread}', 'assistant', '[{"type":"text","step":0,"text":"Sorunuzu ilettim."}]');`);
});

test.afterAll(async () => {
    sql(`DELETE FROM users WHERE email LIKE '%+${RUN}@example.com';
         ${dropFakePlatformAI(PROVIDER)}
         DELETE FROM settings WHERE key = 'ai';`);
    await ali?.context.close();
    await mehmet?.context.close();
});

test('the status follows the member and their choice', async () => {
    const { page } = mehmet;
    await expect(page.getByTestId('my-status-text')).toHaveText('Available');
    await page.getByTestId('user-menu').click();
    await page.getByRole('menuitemradio', { name: 'Busy' }).click();
    await expect(page.getByTestId('my-status-text')).toHaveText('Busy');
    await shot(page, 'member-status');
    await page.getByRole('menuitemradio', { name: 'Available' }).click();
    await expect(page.getByTestId('my-status-text')).toHaveText('Available');
    await page.keyboard.press('Escape');
});

test('a question waits beside the work and is answered', async () => {
    const { page } = mehmet;
    await page.goto('/account/profile');
    const field = page.getByRole('main').getByRole('textbox').first();
    await field.fill('yaz');
    asks('Vitrin ne zaman gelir?');
    const pill = page.getByTestId('colleague-questions-pill');
    await expect(pill).toContainText('Ali Örnek', { timeout: 20_000 });
    // Nothing opened and the member goes on writing.
    await expect(page.getByTestId('colleague-questions')).toHaveCount(0);
    await page.keyboard.type('ı');
    await expect(field).toHaveValue('yazı');
    await expect(page.getByTestId('topbar-assistant')).toHaveAttribute(
        'data-state-ora',
        'question',
    );
    await pill.click();
    const card = page.getByTestId('colleague-question');
    await expect(card).toContainText('Vitrin ne zaman gelir?');
    await shot(page, 'colleague-question');
    await page.getByTestId('colleague-question-answer').fill('Salı günü.');
    await ali.page.goto(`/assistant?chat=${thread}`);
    const mine = ali.page.getByTestId('my-colleague-question');
    await expect(mine).toHaveAttribute('data-status', 'waiting');
    await page.getByTestId('colleague-question-send').click();
    await expect(card).toHaveCount(0);
    // It comes to the same chat by itself.
    await expect(ali.page.getByTestId('colleague-answer')).toHaveText(
        'Salı günü.',
        { timeout: 20_000 },
    );
    await shot(ali.page, 'colleague-answer');
});

test('somebody else is named, and asked with a press', async () => {
    asks('Fatura nerede?');
    const { page } = mehmet;
    await page.getByTestId('colleague-questions-pill').click();
    await page.getByRole('button', { name: 'Suggest somebody else' }).click();
    await page.getByRole('menuitem', { name: /Ayşe Örnek/ }).click();
    const mine = ali.page.locator('[data-status="unknown"]');
    await expect(mine).toContainText('Mehmet Örnek suggests asking Ayşe', {
        timeout: 20_000,
    });
    await shot(ali.page, 'colleague-suggested');
    await mine.getByRole('button', { name: 'Ask Ayşe Örnek' }).click();
    await expect
        .poll(() =>
            sql(
                `SELECT count(*) FROM colleague_questions WHERE colleague_id = '${ayse}' AND status = 'waiting'`,
            ),
        )
        .toBe('1');
    await ali.page
        .getByRole('button', { name: 'Take the question back' })
        .click();
    await expect(ali.page.locator('[data-status="withdrawn"]')).toBeVisible();
});

test('the member switches these questions off', async () => {
    const { page } = mehmet;
    await page.goto('/account/notifications');
    const on = page.getByLabel('Colleagues may ask me');
    await expect(on).toBeChecked();
    await on.click();
    await expect(on).not.toBeChecked();
    await on.scrollIntoViewIfNeeded();
    await shot(page, 'colleague-setting');
    expect(
        sql(
            `SELECT count(*) FROM colleague_question_refusals WHERE user_id = '${mehmet.id}'`,
        ),
    ).toBe('1');
});
