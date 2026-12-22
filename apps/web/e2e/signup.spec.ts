import { expect, test } from '@playwright/test';
import { PLATFORM, waitForMail } from './platform';
import { homeHeading } from './regexp';

/**
 * Self sign-up end to end on the shared app host:
 * the form asks for no address (the company is used at app.<base>), the
 * verification link arrives by e-mail (read from the stack's Mailpit) and
 * points at the shared host naming the workspace, and the new owner signs
 * in there.
 */

const RUN = Date.now().toString(36);
const PERSON = {
    name: 'Sam Signup',
    email: `sam+${RUN}@example.com`,
    password: 'Sunny-meadow-lantern-58', // gitleaks:allow (test fixture)
};
const COMPANY = { name: `Sunny ${RUN}` };

test('sign-up, e-mail verification and the first sign-in at the shared host', async ({
    page,
}) => {
    const shared = new URL(PLATFORM.platformUrl).host;
    await page.goto(PLATFORM.platformUrl + '/signup');
    await expect(
        page.getByRole('heading', { name: 'Start with Messora' }),
    ).toBeVisible();
    // No panel address to choose any more.
    await expect(page.getByLabel('Panel address')).toHaveCount(0);
    await page.getByLabel('Full name').fill(PERSON.name);
    await page.getByLabel('Work e-mail').fill(PERSON.email);
    await page.getByLabel('Password', { exact: true }).fill(PERSON.password);
    await page.getByLabel('Company name').fill(COMPANY.name);
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(
        page.getByRole('heading', { name: 'Check your e-mail' }),
    ).toBeVisible();

    // Not before the address is verified.
    await page.goto(PLATFORM.platformUrl + '/login');
    await page.getByLabel('E-mail').fill(PERSON.email);
    await page.getByLabel('Password', { exact: true }).fill(PERSON.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByText('Confirm your e-mail address first'),
    ).toBeVisible();

    const text = await waitForMail(PERSON.email, /Confirm your e-mail/);
    const link =
        /https?:\/\/\S+\/verify-email\?token=msv_[A-Za-z0-9_-]+\S*/.exec(
            text,
        )?.[0];
    expect(link, 'verification link in the e-mail').toBeTruthy();
    expect(new URL(link!).host).toBe(shared);
    await page.goto(link!);
    await expect(page.getByText('Your e-mail is verified')).toBeVisible();
    await page.getByRole('link', { name: 'Continue to sign in' }).click();
    await expect(page).toHaveURL(/\/login\?verified=1/);
    expect(new URL(page.url()).host).toBe(shared);
    await expect(
        page.getByText('Your e-mail address is verified.'),
    ).toBeVisible();

    await page.getByLabel('E-mail').fill(PERSON.email);
    await page.getByLabel('Password', { exact: true }).fill(PERSON.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Sam') }),
    ).toBeVisible();
    expect(new URL(page.url()).host).toBe(shared);

    // A brand-new workspace's home: nothing waits, so the heading says so
    // and the list is calm; no figure (both weeks are zero); the setup and
    // two-step rows are only information. The setup banner gives way to the
    // setup row here.
    await expect(page.getByTestId('home-heading')).toHaveText(
        /Nothing is waiting for you/,
    );
    await expect(page.getByTestId('attention-empty')).toContainText(
        'Nothing is waiting for you right now',
    );
    await expect(page.getByTestId('trend-figure')).toHaveCount(0);
    const rows = page.getByTestId('attention-row');
    await expect(rows.and(page.locator('[data-key="mfa"]'))).toHaveAttribute(
        'data-tone',
        'info',
    );
    await expect(rows.and(page.locator('[data-key="setup"]'))).toBeVisible();
    await expect(rows.and(page.locator('[data-tone="danger"]'))).toHaveCount(0);
    // The banner's link; the setup row's action is "Continue setup".
    await expect(page.getByRole('link', { name: 'Resume setup' })).toHaveCount(
        0,
    );

    // A second verification attempt with the used link is refused.
    await page.goto(link!);
    await expect(page.getByText('Already verified')).toBeVisible();
    // The welcome e-mail followed the verification, linking to the shared
    // host with the workspace named.
    const welcome = await waitForMail(
        PERSON.email,
        /Welcome to Messora|hoş geldiniz/i,
    );
    expect(welcome).toContain(`${shared}/?workspace=`);
});
