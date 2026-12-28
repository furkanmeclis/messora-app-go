import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin, waitForMail } from './platform';
import { homeHeading } from './regexp';

/**
 * Support tickets and feedback. A member opens a ticket with
 * a screenshot (uploaded; the context is shown before sending), the
 * platform admin answers it in the support inbox and adds an internal
 * note, the member sees the reply (never the note) without reloading and
 * gets the e-mail, each side's half-typed text stays while the other writes,
 * and the feedback widget sends an item to the admin's feedback board.
 * Needs identity.spec.ts first (the password hash, the admin's second
 * factor). With E2E_SHOTS=<dir> it saves light and dark screenshots.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const USER = { email: 'sue@example.com', password: 'Another-strong-pass-73' };
const TAG = String(Date.now()).slice(-6);
const SUBJECT = `Campaign report stays empty ${TAG}`;
// A 1×1 PNG.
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
        await page.screenshot({
            path: join(SHOTS, `${name}-${scheme}.png`),
            fullPage: true,
        });
    }
    await page.emulateMedia({ colorScheme: 'light' });
}

async function signIn(page: Page) {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(USER.email);
    await page.getByLabel('Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Sue') }),
    ).toBeVisible();
}

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    // A plain member: no support.manage, so only their own tickets.
    sql(`
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_support', 'Support member (E2E)', 30)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, 'contacts.read' FROM r ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${USER.email}', 'Sue Support', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
});

test('a member opens a ticket, support answers, the member sees the reply', async ({
    browser,
    browserName,
}) => {
    const member = await browser.newContext();
    const page = await member.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await signIn(page);

    // The help menu leads to a new ticket about the current page.
    await page.getByTestId('help-menu').click();
    await page.getByRole('menuitem', { name: 'New support ticket' }).click();
    await expect(page).toHaveURL(/\/support\/new\?from=/);
    await expect(
        page.getByRole('heading', { name: 'New support ticket' }),
    ).toBeVisible();
    await page.getByLabel('Subject').fill(SUBJECT);
    await page.getByRole('radio', { name: 'High' }).click();
    // The description is the rich-text editor (a contenteditable): text
    // filled in one go is read as Markdown, typed shortcuts format too.
    const description = page.getByLabel('Description');
    await description.fill(
        'The **November** report shows no rows.\n\n1. Open campaigns\n2. Open the report',
    );
    await expect(description.locator('strong')).toHaveText('November');
    await description.press('End');
    await description.press('Enter');
    await description.press('Enter');
    await description.pressSequentially('- shown in ~~November~~ only');
    await expect(description.locator('ul li')).toContainText('shown in');
    // A screenshot as a file (screen capture needs a person to pick a tab).
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Attach file' }).click();
    await (
        await chooser
    ).setFiles({
        name: 'report.png',
        mimeType: 'image/png',
        buffer: PNG,
    });
    await expect(page.getByTestId('support-pending')).toContainText(
        'report.png',
    );
    // The context is shown before sending.
    const ctx = page.getByTestId('support-context');
    await expect(ctx).toContainText('Browser');
    await expect(ctx).toContainText('Sue Support');
    await shoot(page, 'tenant-new-ticket');
    await page.getByTestId('support-submit').click();
    await expect(page).toHaveURL(/\/support\/[0-9a-f-]{36}$/);
    const ticketUrl = page.url();
    const number = (
        await page.getByTestId('support-number').innerText()
    ).trim();
    expect(number).toMatch(/^MSR-T-\d{6,}$/);
    const shown = page.getByTestId('support-description');
    await expect(shown).toContainText('November');
    // Stored as Markdown, rendered as elements: bold, the list, the bullet.
    await expect(shown.locator('strong')).toHaveText('November');
    await expect(shown.locator('ol > li')).toHaveCount(2);
    await expect(shown.locator('ul > li')).toContainText('shown in');
    await expect(shown.locator('del')).toHaveText('November');
    await expect(page.getByTestId('support-attachment')).toContainText(
        'report.png',
    );
    // The confirmation e-mail.
    expect(
        await waitForMail(USER.email, new RegExp(`received.*${number}`)),
    ).toContain(SUBJECT);

    // The member starts a reply and leaves the page open.
    await page.getByTestId('support-reply-body').fill('It works');

    // The platform admin answers in the support inbox.
    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    await signInAdmin(admin);
    await admin.goto(PLATFORM.adminUrl + '/tickets');
    await expect(
        admin.getByRole('heading', { name: 'Support inbox' }),
    ).toBeVisible();
    const row = admin.getByTestId('inbox-row').filter({ hasText: SUBJECT });
    await expect(row).toBeVisible();
    await expect(row.getByTestId('sla-state').first()).toBeVisible();
    await shoot(admin, 'admin-inbox');
    await row.getByRole('link', { name: SUBJECT }).click();
    await expect(admin.getByTestId('support-description')).toContainText(
        'November',
    );
    // An internal note first, then the public reply.
    await admin.getByRole('radio', { name: 'Internal note' }).click();
    await admin
        .getByTestId('admin-reply-body')
        .fill(`Internal: reproduced ${TAG}`);
    await admin.getByTestId('admin-reply-send').click();
    await expect(admin.getByTestId('support-thread')).toContainText(
        `Internal: reproduced ${TAG}`,
    );
    await admin.getByRole('radio', { name: 'Reply to the customer' }).click();
    await admin
        .getByTestId('admin-reply-body')
        .fill(`Thanks! The filter is fixed; please reload the report. ${TAG}`);
    await admin.getByTestId('admin-reply-send').click();
    await expect(admin.getByTestId('support-thread')).toContainText(
        'The filter is fixed',
    );
    await expect(
        admin.getByTestId('admin-detail-facts').getByTestId('ticket-status'),
    ).toContainText('Waiting for customer');
    // Every part of the ticket is a card of its own.
    for (const part of ['conversation', 'handling', 'customer', 'sla'])
        await expect(admin.getByTestId(`ticket-${part}`)).toBeVisible();
    await shoot(admin, 'admin-ticket');

    // The member sees the reply, never the note, and gets the e-mail.
    expect(
        await waitForMail(USER.email, new RegExp(`Support replied.*${number}`)),
    ).toContain('The filter is fixed');
    // The page was never reloaded, and what they were typing is still there.
    expect(page.url()).toBe(ticketUrl);
    const thread = page.getByTestId('support-thread');
    await expect(thread).toContainText('The filter is fixed');
    await expect(thread).not.toContainText('Internal: reproduced');
    await expect(page.getByTestId('support-reply-body')).toContainText(
        'It works',
    );
    await expect(page.getByTestId('help-unread')).toHaveCount(0);
    await expect(page.getByTestId('support-status')).toContainText(
        'Waiting for you',
    );
    await page
        .getByTestId('support-reply-body')
        .fill('It works now, thank you!');
    await admin.getByTestId('admin-reply-body').fill('Glad to');
    await page.getByTestId('support-reply-send').click();
    await expect(thread).toContainText('It works now');
    // The open admin page shows it too and keeps the text being typed.
    await expect(admin.getByTestId('support-thread')).toContainText(
        'It works now',
    );
    await expect(admin.getByTestId('admin-reply-body')).toContainText(
        'Glad to',
    );
    await shoot(page, 'tenant-ticket');

    // The list shows it.
    await page.goto('/support');
    const mine = page
        .getByTestId('support-ticket-row')
        .filter({ hasText: SUBJECT });
    await expect(mine).toBeVisible();
    await expect(mine).not.toContainText('New reply');
    // A reply arriving now marks the row and the help menu, live.
    await admin.getByTestId('admin-reply-body').fill('Glad to hear that!');
    await admin.getByTestId('admin-reply-send').click();
    await expect(mine).toContainText('New reply');
    await expect(page.getByTestId('help-unread')).toBeVisible();
    await shoot(page, 'tenant-tickets');

    // On a slow device the list hydrates after the menu and the live
    // connection: a reply sent meanwhile still marks the row.
    await page.goto(ticketUrl);
    await expect(thread).toContainText('Glad to hear that!');
    await expect(page.getByTestId('help-unread')).toHaveCount(0);
    // Only Chromium can slow the processor down.
    const cdp =
        browserName === 'chromium' ? await member.newCDPSession(page) : null;
    await cdp?.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await page.goto('/support', { waitUntil: 'commit' });
    await expect(mine).toBeVisible();
    await expect(mine).not.toContainText('New reply');
    await admin.getByTestId('admin-reply-body').fill('One more thing.');
    await admin.getByTestId('admin-reply-send').click();
    await expect(page.getByTestId('help-unread')).toBeVisible();
    await expect(mine).toContainText('New reply');
    await cdp?.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(errors, 'browser errors').toEqual([]);
    await adminCtx.close();
    await member.close();
});

test('the feedback widget sends feedback to the admin board', async ({
    browser,
}) => {
    const member = await browser.newContext();
    const page = await member.newPage();
    await signIn(page);
    await page.getByTestId('help-menu').click();
    await page.getByTestId('feedback-open').click();
    const dialog = page.getByTestId('feedback-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('feedback-rating-4').click();
    await dialog
        .getByTestId('feedback-message')
        .fill(`The new inbox is great ${TAG}`);
    await shoot(page, 'tenant-feedback');

    // Screenshots: the form gives way to a bar, the person goes anywhere and
    // captures; the browser asks for the screen once and the text stays.
    await page.evaluate(() => {
        const w = window as Window & { asked?: number };
        w.asked = 0;
        navigator.mediaDevices.getDisplayMedia = async () => {
            w.asked! += 1;
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 32;
            const draw = canvas.getContext('2d')!;
            setInterval(() => draw.fillRect(0, 0, 32, 32), 30);
            return canvas.captureStream();
        };
    });
    await dialog.getByTestId('support-screenshot').click();
    await expect(dialog).toBeHidden();
    const bar = page.getByTestId('feedback-bar');
    await bar.getByTestId('feedback-capture').click();
    await expect(bar).toContainText('1 added');
    await page
        .locator('[data-sidebar="sidebar"]')
        .getByRole('link', { name: 'Contacts' })
        .click();
    await expect(page).toHaveURL(/\/contacts$/);
    await bar.getByTestId('feedback-capture').click();
    await expect(bar).toContainText('2 added');
    expect(
        await page.evaluate(
            () => (window as Window & { asked?: number }).asked,
        ),
    ).toBe(1);
    await shoot(page, 'tenant-feedback-capture');
    await bar.getByTestId('feedback-back').click();
    await expect(dialog.getByTestId('feedback-message')).toHaveValue(
        `The new inbox is great ${TAG}`,
    );
    await expect(
        dialog.getByTestId('support-pending').getByRole('listitem'),
    ).toHaveCount(2);
    await dialog.getByTestId('feedback-submit').click();
    await expect(page.getByText('Thank you for your feedback!')).toBeVisible();
    await expect(dialog).toBeHidden();

    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    await signInAdmin(admin);
    await admin.goto(PLATFORM.adminUrl + '/feedback');
    const row = admin
        .getByTestId('feedback-row')
        .filter({ hasText: `The new inbox is great ${TAG}` });
    await expect(row).toBeVisible();
    await shoot(admin, 'admin-feedback');
    // One labelled click marks it as reviewed.
    await row.getByRole('button', { name: 'Mark reviewed' }).click();
    await expect(row.getByTestId('feedback-status')).toHaveAttribute(
        'data-status',
        'reviewed',
    );
    await expect(row.getByTestId('feedback-review')).toHaveCount(0);
    await admin.goto(PLATFORM.adminUrl + '/settings/support');
    await expect(admin.getByTestId('support-settings')).toBeVisible();
    await shoot(admin, 'admin-settings');
    await adminCtx.close();
    await member.close();
});
