import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { totp } from './totp';

/**
 * Paths of the management screens that a usability review found broken
 * (docs/reviews/2026-12-management.md): confirmations that did nothing,
 * typed text lost with the connection, a session ended or an account changed
 * in another tab, and an editor the keyboard could not leave.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const RUN = Date.now().toString(36);
const ADMIN = {
    name: 'Mina Management',
    email: `mina+${RUN}@example.com`,
    password: 'Quiet-harbours-open-late-58',
};
const PROFILE = `Shared ${RUN}`;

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

test.beforeAll(async ({ browser }) => {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${ADMIN.email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = 'admin';`);
    context = await browser.newContext();
    page = await context.newPage();
    await page.goto(`/invite?token=${token}`);
    await page.getByLabel('Your name').fill(ADMIN.name);
    await page.getByLabel('Password', { exact: true }).fill(ADMIN.password);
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
    sql(`DELETE FROM ai_profiles WHERE name LIKE '%${RUN}%';`);
    await context?.close();
});

test('ending all other sessions works after confirming', async () => {
    sql(`INSERT INTO user_sessions SELECT (jsonb_populate_record(s, jsonb_build_object(
             'id', gen_random_uuid(), 'token_hash', '\\x' || encode(sha256('${RUN}'), 'hex')))).*
         FROM user_sessions s JOIN users u ON u.id = s.user_id
         WHERE u.email = '${ADMIN.email}' LIMIT 1;`);
    await page.goto('/account/security');
    await page
        .getByRole('button', { name: 'Sign out all other sessions' })
        .click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: /sign out/i })
        .click();
    await expect(
        page.getByText('All other sessions were signed out.'),
    ).toBeVisible();
});

test('a change made without a connection is saved once it is back', async () => {
    await page.goto('/settings');
    const name = page.locator('#organization_name');
    const before = await name.inputValue();
    await name.fill(`${before} ${RUN}`);
    await context.setOffline(true);
    await name.press('Enter');
    await expect(page.getByText('No connection')).toBeVisible();
    await expect(name).toHaveValue(`${before} ${RUN}`);
    await context.setOffline(false);
    await expect(page.getByText('No connection')).toBeHidden();
    await expect
        .poll(async () => {
            await page.reload();
            return name.inputValue();
        })
        .toBe(`${before} ${RUN}`);
    await name.fill('   ');
    await name.press('Enter');
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await name.fill(before);
    await name.press('Enter');
    await expect(name).not.toHaveAttribute('aria-invalid', 'true');
});

test('an older tab does not overwrite a newer AI profile', async () => {
    const id = sql(
        `INSERT INTO ai_profiles (name) VALUES ('${PROFILE}') RETURNING id;`,
    );
    const other = await context.newPage();
    await page.goto(`/ai-profiles/${id}`);
    await other.goto(`/ai-profiles/${id}`);
    const field = (p: Page) => p.getByLabel('Profile name');
    await field(other).fill(`${PROFILE} new`);
    await other.getByTestId('ai-profile-save').click();
    await expect
        .poll(() => sql(`SELECT name FROM ai_profiles WHERE id = '${id}'`))
        .toBe(`${PROFILE} new`);
    await field(page).fill(`${PROFILE} old`);
    await page.getByTestId('ai-profile-save').click();
    await expect(page.getByText(/changed elsewhere/)).toBeVisible();
    expect(sql(`SELECT name FROM ai_profiles WHERE id = '${id}'`)).toBe(
        `${PROFILE} new`,
    );
    await other.close();
});

test('an older tab does not overwrite a newer company setting', async () => {
    const other = await context.newPage();
    await page.goto('/settings');
    await other.goto('/settings');
    const field = (p: Page) => p.locator('#organization_name');
    const before = await field(page).inputValue();
    await field(other).fill(`${before} newer`);
    await field(other).press('Enter');
    await expect(other.getByText('Settings saved')).toBeVisible();
    await field(page).fill(`${before} older`);
    await field(page).press('Enter');
    await expect(page.getByText(/changed somewhere else/)).toBeVisible();
    await other.reload();
    await expect(field(other)).toHaveValue(`${before} newer`);
    await field(other).fill(before);
    await field(other).press('Enter');
    await expect(other.getByText('Settings saved')).toBeVisible();
    await other.close();
});

test('a number that is not allowed is not saved as another one', async () => {
    await page.goto('/settings');
    const idle = page.getByRole('spinbutton').first();
    const before = await idle.inputValue();
    await idle.fill('99999');
    await expect(idle).toHaveAttribute('aria-invalid', 'true');
    await idle.press('Enter');
    await expect(page.getByText('Settings saved')).toBeHidden();
    await idle.blur();
    await expect(idle).toHaveValue(before);
});

test('the back button and the search ask before typed text is lost', async () => {
    await page.goto('/support');
    await page.locator('a[href="/support/new"]').first().click();
    await expect(page).toHaveURL(/\/support\/new$/);
    const subject = page.getByRole('textbox').first();
    await subject.fill('Half a request');
    const ask = page.getByRole('alertdialog');
    const stay = ask.getByRole('button', { name: 'Stay on this page' });
    // page.goBack() would wait for a page that the question holds back.
    const back = () => page.evaluate(() => window.history.back());

    await back();
    await stay.click();
    await expect(page).toHaveURL(/\/support\/new$/);
    await expect(subject).toHaveValue('Half a request');

    await page.keyboard.press('Control+k');
    await page.keyboard.type('Audit log');
    await expect(page.getByTestId('command-palette')).toContainText(
        'Audit log',
    );
    await page.keyboard.press('Enter');
    await stay.click();
    await expect(subject).toHaveValue('Half a request');

    await back();
    await ask.getByRole('button', { name: /Leave/ }).click();
    await expect(page).toHaveURL(/\/support$/);
});

test('Tab leaves the text editor', async () => {
    await page.goto('/support/new');
    const editor = page.locator('[data-slate-editor="true"]').first();
    await editor.click();
    await page.keyboard.type('Hello');
    await page.keyboard.press('Tab');
    await expect(editor).not.toBeFocused();
});

test('the tab icon stays Messora’s when the company has a logo', async () => {
    const icon = page.locator('link[rel="icon"]');
    const check = async () => {
        await expect(icon).toHaveCount(1);
        await expect(icon).toHaveAttribute('type', 'image/svg+xml');
        await expect(icon).toHaveAttribute('href', '/bff/favicon?v=messora-3');
        const r = await page.request.get('/bff/favicon', { maxRedirects: 0 });
        expect(r.status()).toBe(200);
        expect(r.headers()['content-type']).toContain('image/svg+xml');
        // The address a browser asks for by itself answers with it too.
        const byDefault = await page.request.get('/favicon.ico', {
            maxRedirects: 0,
        });
        expect(byDefault.status()).toBe(200);
        expect(await byDefault.text()).toBe(await r.text());
        return r.text();
    };
    await page.goto('/settings');
    const before = await check();
    expect(before).toContain('#3b4cca');

    await page.locator('input[type="file"]').setInputFiles({
        name: 'logo.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            'base64',
        ),
    });
    await expect(page.getByText('Logo updated')).toBeVisible();
    // The panel itself shows the company's logo.
    await page.reload();
    await expect(page.locator('img[src*="/bff/logo"]').first()).toBeVisible();
    expect(await check()).toBe(before);

    await page.getByRole('button', { name: 'Remove logo' }).click();
    await expect(page.getByText('Logo removed')).toBeVisible();
});
