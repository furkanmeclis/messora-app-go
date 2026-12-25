import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { platformStateFile, PLATFORM, waitForMail } from './platform';
import { totp } from './totp';
import { homeHeading } from './regexp';

/**
 * The whole identity journey on a fresh installation, in order:
 * the platform admin (created by `messora admin create` in scripts/e2e.sh)
 * signs in to the admin host and enrols two-factor authentication →
 * invites the owner of the first workspace → the owner joins, runs the
 * wizard and enrols 2FA → invitation → invitee joins with a restricted
 * role → owner signs in with a second factor → API key → audit.
 * Any uncaught browser error fails the test.
 */

const OWNER = {
    org: 'Acme E2E',
    name: 'Olivia Owner',
    email: 'olivia@example.com',
    password: 'Correct-horse-staple-91',
};
const AGENT = {
    name: 'Ari Agent',
    email: 'ari@example.com',
    password: 'Another-strong-pass-73',
};

const state: {
    secret?: string;
    recovery?: string[];
    inviteUrl?: string;
    ownerInviteUrl?: string;
} = {};

function watchErrors(page: Page) {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
    });
    return () => expect(errors, 'browser errors').toEqual([]);
}

/** A code from the next 30-second step, so it is never one already used. */
function freshCode(secret: string) {
    return totp(secret, Date.now() + 30_000);
}

/** The link of the invitation e-mail: unlike the shown one it also proves
 * the address, so the person is signed in at once. */
async function mailedInvite(to: string): Promise<string> {
    const link = /https?:\/\/\S+\/invite\?token=msi_\S+/.exec(
        await waitForMail(to, /./),
    );
    if (!link) throw new Error(`no invitation link in the e-mail to ${to}`);
    return link[0];
}

test.describe.configure({ mode: 'serial' });

/** The company every installation starts with (tenant.DefaultID). */
const FIRST_COMPANY = '00000000-0000-0000-0000-000000000001';

test('the platform admin enrols two-factor authentication and invites the first owner', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await page.goto(PLATFORM.adminUrl + '/login');
    await expect(
        page.getByRole('heading', { name: 'Platform admin' }),
    ).toBeVisible();
    await page.getByLabel('E-mail').fill(PLATFORM.email);
    await page.getByLabel('Password', { exact: true }).fill(PLATFORM.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    // Two-factor authentication is mandatory for platform admins.
    await expect(page).toHaveURL(/\/enroll$/);
    await page.goto(PLATFORM.adminUrl + '/tenants');
    await expect(page).toHaveURL(/\/enroll$/);
    await page.getByRole('button', { name: 'Show the QR code' }).click();
    const secret = await page
        .getByTestId('totp-secret')
        .getAttribute('data-secret');
    expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
    await page.getByLabel('Digit 1 of 6').fill(totp(secret!));
    await page.getByRole('button', { name: 'Turn on' }).click();
    const codes = page.getByTestId('recovery-codes').locator('li');
    await expect(codes).toHaveCount(10);
    writeFileSync(
        platformStateFile(),
        JSON.stringify({ secret, recovery: await codes.allInnerTexts() }),
        { mode: 0o600 }, // the second factor: owner-only
    );
    await page.getByRole('link', { name: 'Continue to the panel' }).click();
    await expect(page.getByTestId('admin-breadcrumbs')).toBeVisible();

    // The installation's first workspace is the platform's own: it is not
    // listed, its page opens by address.
    await page.goto(PLATFORM.adminUrl + '/tenants');
    await expect(
        page.getByRole('button', { name: 'New company' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Default' })).toHaveCount(0);
    // A company for the specs that need one in the list.
    await page.getByRole('button', { name: 'New company' }).click();
    await page.getByRole('dialog').getByLabel('Company name').fill('Listed');
    await page.getByRole('dialog').getByLabel('Address').fill('listed');
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Create' })
        .click();
    await page
        .getByRole('dialog')
        .getByRole('link', { name: 'Listed' })
        .click();
    await expect(page.getByTestId('admin-detail-header')).toBeVisible();

    // It has no people yet.
    await page.goto(PLATFORM.adminUrl + '/tenants/' + FIRST_COMPANY);
    await expect(page.getByTestId('signal-no_owner')).toBeVisible();
    await page.getByTestId('company-tab-people').click();
    await page.getByRole('button', { name: 'Invite owner' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('E-mail').fill(OWNER.email);
    await dialog.getByRole('button', { name: 'Invite owner' }).click();
    const link = dialog.getByTestId('owner-accept-url');
    await expect(link).toHaveValue(/\/invite\?token=msi_/);
    state.ownerInviteUrl = await mailedInvite(OWNER.email);
    noErrors();
});

test('the owner joins, runs the wizard and enrols two-factor authentication', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    // The link names the workspace's main address; tenant #1 also answers
    // at the stack's own address, where the other specs sign in.
    const url = new URL(state.ownerInviteUrl!);
    await page.goto(url.pathname + url.search);
    await expect(page.getByText('You were invited as Owner.')).toBeVisible();
    await page.getByLabel('Your name').fill(OWNER.name);
    await page.getByLabel('Password', { exact: true }).fill(OWNER.password);
    await page.getByRole('button', { name: 'Join' }).click();

    // A new owner lands in the setup.
    await expect(page).toHaveURL(/\/welcome$/);
    const step = (name: string) =>
        expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    const cont = () =>
        page.getByRole('button', { name: 'Continue', exact: true }).click();
    await step('Connect your WhatsApp number');
    await page.getByRole('button', { name: 'Skip for now' }).click();
    // The sector, with its message templates ticked; the choice is saved
    // with the step.
    await expect(
        page.getByRole('heading', { name: 'Your sector' }),
    ).toBeVisible();
    await page.getByTestId('sector-health').click();
    await expect(
        page
            .getByTestId('sector-guide')
            .getByRole('checkbox', { name: 'Appointment reminder' }),
    ).toBeChecked();
    await cont(); // sector
    await step('Outgoing e-mail');
    await cont(); // e-mail
    await step('Invite your team');
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Olivia') }),
    ).toBeVisible();

    // The company's name, and two-factor for its owners and admins.
    await page.goto('/settings');
    await page.getByLabel('Organisation name').fill(OWNER.org);
    await page.getByRole('button', { name: /^Save/ }).first().click();
    await expect(page.getByText(OWNER.org).first()).toBeVisible();
    const security = page.locator('#security');
    await security.getByRole('checkbox', { name: 'Owner' }).click();
    await security.getByRole('checkbox', { name: 'Admin' }).click();
    await security.getByRole('button', { name: /^Save/ }).first().click();

    // Now the policy applies to the owner: enrolment comes first.
    await expect(page).toHaveURL(/\/account\/security\?enroll=1/);
    await expect(
        page.getByText('Two-factor authentication is required'),
    ).toBeVisible();
    await page.goto('/users');
    await expect(page).toHaveURL(/\/account\/security\?enroll=1/);

    await page.getByRole('button', { name: 'Set up now' }).click();
    const secret = (await page.locator('code.break-all').innerText()).trim();
    expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
    await expect(
        page.getByAltText('QR code for your authenticator app'),
    ).toBeVisible();
    await page.getByLabel('Code from the app').fill(totp(secret));
    await page.getByRole('button', { name: 'Turn on' }).click();

    const codes = page.locator('pre span');
    await expect(codes).toHaveCount(10);
    state.recovery = await codes.allInnerTexts();
    state.secret = secret;
    await page.getByRole('button', { name: 'I saved them' }).click();

    await page.goto('/');
    await expect(
        page.getByRole('heading', { name: homeHeading('Olivia') }),
    ).toBeVisible();
    // The overview is the operations center; the installation's health
    // is the platform admin's (no System tab for workspaces).
    await expect(page.getByTestId('ops-center')).toBeVisible();
    await expect(page.getByRole('link', { name: 'System' })).toHaveCount(0);
    await expect(page.getByText(OWNER.org).first()).toBeVisible();
    noErrors();
});

test('owner invites an agent', async ({ page }) => {
    const noErrors = watchErrors(page);
    await signIn(page, OWNER.email, OWNER.password, () =>
        state.recovery!.shift()!,
    );

    await page.goto('/users');
    await page.getByRole('button', { name: 'Invite user' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('E-mail').fill(AGENT.email);
    await dialog.getByRole('button', { name: 'Send invitation' }).click();
    // A link is shown once; the e-mail (the stack's mail catcher) has its own.
    const link = dialog.locator('input[readonly]');
    await expect(link).toHaveValue(/\/invite\?token=msi_/);
    state.inviteUrl = await mailedInvite(AGENT.email);
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('Pending invitations')).toBeVisible();
    // The address appears in the invitation row (and may also be echoed in
    // the success toast); one visible match is enough.
    await expect(page.getByText(AGENT.email).first()).toBeVisible();
    noErrors();
});

test('invitee joins as an agent and sees only what the role allows', async ({
    browser,
}) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const noErrors = watchErrors(page);

    const url = new URL(state.inviteUrl!);
    await page.goto(url.pathname + url.search);
    await expect(page.getByText('You were invited as Agent.')).toBeVisible();
    await page.getByLabel('Your name').fill(AGENT.name);
    await page.getByLabel('Password', { exact: true }).fill('password1234');
    await page.getByRole('button', { name: 'Join' }).click();
    await expect(page.getByText(/too common|varied/)).toBeVisible();
    // A rejected submission keeps what the user typed (except the password).
    await expect(page.getByLabel('Your name')).toHaveValue(AGENT.name);
    await page.getByLabel('Password', { exact: true }).fill(AGENT.password);
    await page.getByRole('button', { name: 'Join' }).click();

    await expect(
        page.getByRole('heading', { name: homeHeading('Ari') }),
    ).toBeVisible();
    const nav = page.locator('[data-sidebar="sidebar"]');
    await expect(nav.getByRole('link', { name: 'Overview' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Team' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'API keys' })).toHaveCount(0);
    // Direct navigation is refused too, and says so.
    await page.goto('/users');
    await expect(page).toHaveURL(/\/no-access$/);
    await expect(page.getByTestId('no-access')).toBeVisible();
    noErrors();
    await context.close();
});

test('owner signs in with an authenticator code and creates an API key', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page, OWNER.email, OWNER.password, () =>
        freshCode(state.secret!),
    );

    await page.goto('/api-keys');
    await expect(page.getByText('No API keys yet')).toBeVisible();
    await page.getByRole('button', { name: 'Create key' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('CRM sync');
    await dialog.getByLabel('contacts.read').check();
    await dialog.getByRole('button', { name: 'Create key' }).click();
    await expect(dialog.locator('input[readonly]')).toHaveValue(/^msk_live_/);
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('cell', { name: /CRM sync/ })).toBeVisible();

    await page.goto('/audit');
    for (const action of [
        'user.mfa_enable',
        'invitation.create',
        'invitation.accept',
        'api_key.create',
    ]) {
        await expect(
            page.getByTestId('audit-row').filter({ hasText: action }).first(),
        ).toBeVisible();
    }
    // A click opens the entry; filtering by its action is a button there.
    await page
        .getByTestId('audit-row')
        .filter({ hasText: 'api_key.create' })
        .first()
        .click();
    const entry = page.getByTestId('audit-detail');
    await expect(entry).toContainText('api_key.create');
    await expect(page).not.toHaveURL(/action=/);
    await entry.getByRole('button', { name: 'Show only this action' }).click();
    await expect(page).toHaveURL(/action=api_key\.create/);
    noErrors();
});

test('wrong password and unknown e-mail look the same', async ({ page }) => {
    await page.goto('/login');
    for (const email of [OWNER.email, 'nobody@example.com']) {
        await page.getByLabel('E-mail').fill(email);
        await page
            .getByLabel('Password', { exact: true })
            .fill('definitely-wrong');
        await page.getByRole('button', { name: 'Sign in' }).click();
        await expect(
            page.getByText('E-mail or password is incorrect'),
        ).toBeVisible();
    }
});

async function signIn(
    page: Page,
    email: string,
    password: string,
    secondFactor: () => string,
) {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login\/verify/);
    const code = secondFactor();
    if (code.includes('-')) {
        await page
            .getByRole('button', { name: 'Use a recovery code instead' })
            .click();
        await page.getByLabel('Recovery code').fill(code);
    } else {
        // Six boxes; a whole code typed or pasted into the first fills them all.
        await page.getByLabel('Digit 1 of 6').fill(code);
    }
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).not.toHaveURL(/\/login/);
}
