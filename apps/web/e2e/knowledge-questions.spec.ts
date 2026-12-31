import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
    expect,
    test,
    type Browser,
    type BrowserContext,
    type Page,
} from '@playwright/test';
import { totp } from './totp';

/**
 * The questions the AI could not answer (docs/KNOWLEDGE.md §11): joining two
 * that ask the same and undoing it, an agent's answer with its warning, and
 * the manager's approval. The questions of an invented shop are seeded in the
 * database. With E2E_SHOTS=<dir> it saves screenshots.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS ?? '';
const RUN = Date.now().toString(36);
const digits = String(Date.now() % 1_000_000).padStart(6, '0');
const PASSWORD = 'Ask-us-anything-today-58';
const ADMIN = { name: 'Mira Manager', email: `mira+${RUN}@example.com` };
const AGENT = { name: 'Arda Agent', email: `arda+${RUN}@example.com` };
const PROFILE = `Shop ${RUN}`;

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

const contexts: BrowserContext[] = [];
let admin: Page;
let agent: Page;

async function joinAs(browser: Browser, role: string, who: typeof ADMIN) {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${who.email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = '${role}';`);
    const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        deviceScaleFactor: SHOTS ? 2 : 1,
    });
    contexts.push(context);
    const page = await context.newPage();
    await page.goto(`/invite?token=${token}`);
    await page.getByLabel('Your name').fill(who.name);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Join' }).click();
    if (role === 'admin') {
        await expect(page).toHaveURL(/\/account\/security\?enroll=1/);
        await page.getByRole('button', { name: 'Set up now' }).click();
        const secret = (
            await page.locator('code.break-all').innerText()
        ).trim();
        await page.getByLabel('Code from the app').fill(totp(secret));
        await page.getByRole('button', { name: 'Turn on' }).click();
        await expect(page.locator('pre span')).toHaveCount(10);
        await page.getByRole('button', { name: 'I saved them' }).click();
    } else {
        await expect(page).not.toHaveURL(/\/invite/);
    }
    return page;
}

/** The page at desktop and phone width. */
async function shoot(page: Page, name: string, open = '') {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    const url = page.url();
    if (open) await page.locator(open).first().click();
    const size = page.viewportSize()!;
    for (const [device, width, height] of [
        ['desktop', 1440, 1000],
        ['phone', 390, 844],
    ] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(500);
        await page.screenshot({ path: join(SHOTS, `${name}-${device}.png`) });
    }
    await page.setViewportSize(size);
    await page.goto(url);
}

/** A question of `n` customers. */
function asked(question: string, n: number) {
    for (let i = 0; i < n; i++)
        sql(`WITH x AS (SELECT n.id AS phone, p.id AS profile FROM phone_numbers n, ai_profiles p
                        WHERE n.verified_name = 'Questions ${RUN}' AND p.name = '${PROFILE}'),
                  c AS (INSERT INTO contacts (phone_e164, profile_name)
                        VALUES ('+90555' || lpad((random() * 9999999)::int::text, 7, '0'), 'Customer') RETURNING id),
                  v AS (INSERT INTO conversations (contact_id, phone_number_id, last_message_at)
                        SELECT c.id, x.phone, now() FROM c, x RETURNING id)
             INSERT INTO knowledge_questions (conversation_id, profile_id, question, norm)
             SELECT v.id, x.profile, $q$${question}$q$, lower(rtrim($q$${question}$q$, '?')) FROM v, x;`);
}

test.beforeAll(async ({ browser }) => {
    sql(`INSERT INTO extension_installations (extension_key, version, language)
         SELECT key, version, 'en' FROM extension_versions WHERE key IN ('ai-agents', 'ai-knowledge') AND state = 'live'
         ON CONFLICT DO NOTHING;`);
    sql(`WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                    VALUES ('Questions ${RUN}', '6${digits}1', '\\x00', 'disabled') RETURNING id)
         INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
         SELECT id, '6${digits}2', '+1 555 77${digits.slice(0, 2)} ${digits.slice(2)}', 'Questions ${RUN}' FROM a;
         INSERT INTO ai_profiles (name) VALUES ('${PROFILE}');`);
    asked('Kapıda ödeme yapılıyor mu?', 3);
    asked('Kapıda ödeme yapabiliyor muyum?', 2);
    asked('Hediye paketi yapıyor musunuz?', 2);
    asked('3 taksit yapılıyor mu?', 1);
    asked('6 taksit yapılıyor mu?', 1);
    admin = await joinAs(browser, 'admin', ADMIN);
    agent = await joinAs(browser, 'agent', AGENT);
});

test.afterAll(async () => {
    sql(`DELETE FROM conversations WHERE phone_number_id IN (SELECT id FROM phone_numbers WHERE verified_name = 'Questions ${RUN}');
         DELETE FROM knowledge_sources WHERE name = 'Shop ${RUN}';
         DELETE FROM ai_profiles WHERE name = '${PROFILE}';`);
    for (const c of contexts) await c.close();
});

const rows = (page: Page) => page.getByTestId('knowledge-question-row');

test('a person joins two questions that ask the same, and undoes it', async () => {
    await admin.goto('/ai-knowledge?tab=questions');
    await expect(rows(admin)).toHaveCount(5);
    // The two on instalments differ in a number: not suggested.
    const pair = admin.locator('li[data-testid="similar-questions"]');
    await expect(pair).toHaveCount(1);
    await expect(pair).toContainText('Kapıda ödeme yapılıyor mu?');
    await shoot(admin, 'questions');
    await pair.getByRole('button', { name: 'Join' }).click();
    await expect(rows(admin)).toHaveCount(4);
    await expect(rows(admin).first()).toContainText('2 wordings');
    await expect(rows(admin).first()).toContainText('in 5 conversations');
    await admin.getByRole('button', { name: 'Undo' }).click();
    await expect(rows(admin)).toHaveCount(5);
    await expect(pair).toHaveCount(0);
});

test('an agent’s answer waits for approval', async () => {
    await agent.goto('/ai-knowledge');
    const row = rows(agent).filter({ hasText: 'Hediye paketi' });
    await row.getByRole('button', { name: 'Add the answer' }).click();
    const dialog = agent.getByRole('dialog');
    await dialog
        .getByLabel('Answer', { exact: true })
        .fill('Evet, hediye paketi 20 TL.');
    await dialog.getByRole('radio', { name: 'For this customer only' }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog.getByRole('radio', { name: 'For everyone who asks' }).click();
    await dialog.getByRole('button', { name: 'Check' }).click();
    await expect(dialog.getByTestId('answer-warnings')).toContainText('price');
    if (SHOTS) {
        await agent.waitForTimeout(500);
        await agent.screenshot({ path: join(SHOTS, 'warning-desktop.png') });
    }
    await dialog.getByRole('button', { name: 'Send for approval' }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText('Waiting for approval');
    await expect(rows(agent)).toHaveCount(5);
});

test('the manager changes it, approves it, and sees who wrote it', async () => {
    await admin.goto('/ai-knowledge?tab=questions&show=waiting');
    await expect(rows(admin)).toHaveCount(1);
    await shoot(
        admin,
        'review',
        '[data-testid="knowledge-question-row"] button:not([aria-haspopup])',
    );
    await rows(admin).getByRole('button', { name: 'Review' }).click();
    const dialog = admin.getByRole('dialog');
    await expect(dialog).toContainText(`Written by ${AGENT.name}`);
    await dialog
        .getByLabel('Answer', { exact: true })
        .fill('Evet, hediye paketi ücretsiz.');
    const list = dialog.getByLabel('Add to');
    if (await list.isVisible()) {
        await list.click();
        await admin.getByRole('option', { name: 'A new list' }).click();
    }
    await dialog.getByLabel('Name of the new list').fill(`Shop ${RUN}`);
    await dialog.getByRole('button', { name: 'Check' }).click();
    await expect(dialog.getByTestId('answer-warnings')).toHaveCount(0);
    await expect(dialog.getByTestId('answer-preview')).toContainText(
        `Shop ${RUN}`,
    );
    await dialog.getByRole('button', { name: 'Approve and add' }).click();
    await expect(dialog).toBeHidden();
    await admin.goto('/ai-knowledge?tab=answers');
    const answer = admin.getByTestId('knowledge-answer-row').first();
    for (const text of [
        'Evet, hediye paketi ücretsiz.',
        AGENT.name,
        ADMIN.name,
        'in 0 conversations',
    ])
        await expect(answer).toContainText(text);
    await shoot(admin, 'answers');
});
