import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { dropFakePlatformAI, useFakePlatformAI } from './platform-ai';
import { totp } from './totp';

/**
 * The AI asks the team (docs/AI.md "Ask the team"): the switch of a profile,
 * the card, a draft that survives a new message of the customer, and the
 * answer. As in ai-handoff.spec.ts customer messages are seeded with the
 * task the webhook would schedule; the fake provider is 0.9 sure, below the
 * profile's limit, so it always asks. E2E_SHOTS=<dir> keeps screenshots.
 */
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const RUN = Date.now().toString(36);
const ADMIN = {
    name: 'Tuna Soru',
    email: `tuna+${RUN}@example.com`,
    password: 'Ask-the-team-first-58',
};
const PROVIDER = `Fake team ${RUN}`;
const PROFILE = `Ekibe soran ${RUN}`;
const digits = String(Date.now() % 1_000_000).padStart(6, '0');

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

let context: BrowserContext;
let page: Page;
let number = '';
let profile = '';

const shot = (name: string) =>
    SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : undefined;

/** A customer's message with the AI's turn for it. */
function says(conversation: string, wamid: string, body: string) {
    const id = sql(`
        WITH m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                   SELECT phone_number_id, contact_id, 'inbound', '${wamid}-${RUN}', 'text', '${body}', 'received', 'webhook'
                   FROM conversations WHERE id = '${conversation}' RETURNING id, occurred_at)
        UPDATE conversations c SET last_message_id = m.id, last_message_at = m.occurred_at,
               last_inbound_at = m.occurred_at, updated_at = now()
        FROM m WHERE c.id = '${conversation}' RETURNING m.id;`);
    sql(`INSERT INTO outbox_events (topic, payload) VALUES ('task:ai:reply',
             jsonb_build_object('conversation_id', '${conversation}', 'message_id', '${id}'));
         NOTIFY outbox;`);
}

function customer(n: number, name: string): string {
    return sql(`
        WITH c AS (INSERT INTO contacts (phone_e164, profile_name) VALUES ('+90555${digits}${n}', '${name}') RETURNING id)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_at, last_inbound_at, owner_type, ai_mode, ai_mode_set_at, ai_profile_id)
        SELECT id, '${number}', now(), now(), 'ai', 'auto_reply', now(), '${profile}' FROM c RETURNING id;`);
}

test.beforeAll(async ({ browser }) => {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${ADMIN.email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = 'admin';`);
    number = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('Team ${RUN}', '8${digits}1', '\\x00', 'active') RETURNING id)
        INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
        SELECT id, '8${digits}2', '+1 555 ${digits}', 'Team ${RUN}' FROM a RETURNING id;`);
    context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 2,
    });
    page = await context.newPage();
    await page.goto(`/invite?token=${token}`);
    await page.getByLabel('Your name').fill(ADMIN.name);
    await page.getByLabel('Password', { exact: true }).fill(ADMIN.password);
    await page.getByRole('button', { name: 'Join' }).click();
    await page.getByRole('button', { name: 'Set up now' }).click();
    const secret = (await page.locator('code.break-all').innerText()).trim();
    await page.getByLabel('Code from the app').fill(totp(secret));
    await page.getByRole('button', { name: 'Turn on' }).click();
    await expect(page.locator('pre span')).toHaveCount(10);
    await page.getByRole('button', { name: 'I saved them' }).click();
    await useFakePlatformAI(browser, PROVIDER);
    sql(`INSERT INTO settings (key, value) VALUES ('ai', '{"enabled": true}')
         ON CONFLICT (tenant_id, key) DO UPDATE SET value = settings.value || '{"enabled": true}';`);
    profile =
        sql(`INSERT INTO ai_profiles (name, phone_number_id, auto_reply, status, handoff)
        VALUES ('${PROFILE}', '${number}', true, 'active', '{"on_request": true, "on_no_answer": true, "on_low_confidence": 0.95}') RETURNING id;`);
});

test.afterAll(async () => {
    sql(`DELETE FROM ai_profiles WHERE name = '${PROFILE}';
         DELETE FROM contacts WHERE phone_e164 LIKE '+90555${digits}%';
         UPDATE whatsapp_accounts SET status = 'disabled' WHERE waba_id = '8${digits}1';
         ${dropFakePlatformAI(PROVIDER)}
         DELETE FROM settings WHERE key = 'ai';`);
    await context?.close();
});

test('the profile’s switch is off, and says how long the customer may wait', async () => {
    await page.goto(`/ai-profiles/${profile}`);
    const on = page.getByTestId('ai-handoff-ask-team');
    await expect(on).not.toBeChecked();
    await expect(
        page.getByText('The customer may wait up to 10 minutes'),
    ).toBeVisible();
    await on.click();
    await expect(
        page.getByLabel('Message to the customer meanwhile'),
    ).toHaveValue('');
    await on.scrollIntoViewIfNeeded();
    await shot('profile-switch');
    await page.getByTestId('ai-profile-save').click();
    await expect
        .poll(() =>
            sql(
                `SELECT handoff_options->'ask_team'->>'enabled' FROM ai_profiles WHERE id = '${profile}'`,
            ),
        )
        .toBe('true');
});

test('a question is taken, keeps its draft and is answered', async () => {
    const conversation = customer(1, 'Selin Örnek');
    await page.goto('/contacts');
    const search = page.getByRole('searchbox').first();
    await search.focus();
    says(conversation, 'wamid.tq1', 'Vitrin dolabı ne zaman gelir?');
    const card = page.getByTestId('team-question');
    // To somebody who is writing it comes as a small button.
    const pill = page.getByTestId('team-questions-pill');
    await expect(pill).toBeVisible({ timeout: 20_000 });
    await expect(card).toHaveCount(0);
    await expect(search).toBeFocused();
    await shot('small');
    await pill.click();
    // Going back to write puts it away again.
    await expect(card).toBeVisible();
    await search.click();
    await expect(card).toHaveCount(0);
    await pill.click();
    await expect(card).toContainText('Vitrin dolabı ne zaman gelir?');
    await expect(page.getByTestId('topbar-assistant')).toHaveAttribute(
        'data-state-ora',
        'question',
    );
    await shot('question');
    await page.getByTestId('team-question-claim').click();
    const answer = page.getByTestId('team-question-answer');
    await answer.fill('Üç iş günü içinde gelir.');
    says(conversation, 'wamid.tq2', 'Kurulum da var mı?');
    await expect(card).toContainText('The customer wrote again', {
        timeout: 20_000,
    });
    await expect(answer).toHaveValue('Üç iş günü içinde gelir.');
    await shot('wrote-again');
    await page.emulateMedia({ colorScheme: 'dark' });
    await shot('wrote-again-dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.getByTestId('team-question-send').click();
    await expect(card).toBeHidden();
    expect(
        sql(
            `SELECT q.status || ' ' || c.owner_type || ' ' || m.body FROM team_questions q JOIN conversations c ON c.id = q.conversation_id
             JOIN messages m ON m.id = q.answer_message_id WHERE q.conversation_id = '${conversation}'`,
        ),
    ).toBe('answered ai Üç iş günü içinde gelir.');
});

test('the same answer goes to those who are chosen', async () => {
    const first = customer(2, 'Deniz Örnek');
    const second = customer(3, 'Ece Örnek');
    const count = `SELECT count(*) FROM team_questions WHERE status = 'open' AND conversation_id IN ('${first}', '${second}')`;
    // One after the other: the card shows the older question.
    says(first, 'wamid.tq3', 'Hediye paketi yapıyor musunuz?');
    await expect.poll(() => sql(count), { timeout: 20_000 }).toBe('1');
    says(second, 'wamid.tq4', 'Paket hediye olur mu?');
    await expect.poll(() => sql(count), { timeout: 20_000 }).toBe('2');
    // The fake provider writes no question for the knowledge base's list.
    sql(`WITH a AS (INSERT INTO knowledge_questions (conversation_id, question, norm) VALUES ('${first}', 'Hediye paketi var mı?', 'hediye paketi ${RUN}') RETURNING id, topic_id)
         UPDATE team_questions SET knowledge_question_id = a.id FROM a WHERE conversation_id = '${first}';
         INSERT INTO knowledge_questions (conversation_id, question, norm) VALUES ('${second}', 'Hediye paketi var mı?', 'hediye paketi ${RUN}');`);
    await page.goto('/contacts');
    const card = page.getByTestId('team-question');
    await expect(card).toContainText('Deniz Örnek', { timeout: 20_000 });
    await page.getByTestId('team-question-claim').click();
    await page
        .getByTestId('team-question-answer')
        .fill('Evet, ücretsiz paketliyoruz.');
    await page.getByTestId('team-question-send').click();
    const same = page.getByTestId('team-question-same');
    await expect(same).toContainText('Paket hediye olur mu?');
    const box = same.getByRole('checkbox');
    await expect(box).not.toBeChecked();
    await expect(
        same.getByRole('button', { name: 'Send to 0' }),
    ).toBeDisabled();
    await box.click();
    await shot('same');
    await same.getByRole('button', { name: 'Send to 1' }).click();
    await expect(page.getByTestId('team-question-results')).toContainText(
        '1 sent, 0 not sent',
    );
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('team-question-save')).toContainText(
        'Add it to the knowledge base?',
    );
    await shot('knowledge');
    expect(
        sql(
            `SELECT count(*) FROM team_questions WHERE status = 'answered' AND conversation_id IN ('${first}', '${second}')`,
        ),
    ).toBe('2');
});

test('owners and managers see how it goes', async () => {
    await page.goto('/ai-profiles');
    const summary = page.getByTestId('team-question-summary');
    await expect(summary).toContainText('Answered by you');
    await summary.scrollIntoViewIfNeeded();
    await shot('summary');
});
