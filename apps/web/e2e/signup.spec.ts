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

    // The address is known from the sign-up.
    await expect(page.getByLabel('E-mail')).toHaveValue(PERSON.email);
    await page.getByLabel('Password', { exact: true }).fill(PERSON.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    // The first sign-in opens the setup: the number, the sector, the team.
    await expect(page).toHaveURL(/\/welcome$/);
    expect(new URL(page.url()).host).toBe(shared);
    const step = (name: string) =>
        expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await step('Connect your WhatsApp number');
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await step('Your sector');
    // Each step's heading takes the focus.
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.getByTestId('sector-services').click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await step('Invite your team');
    await page.getByRole('textbox', { name: 'E-mail address' }).fill('nope');
    await page.getByRole('button', { name: 'Invite and finish' }).click();
    await expect(page.getByText(/valid e-mail/i)).toBeVisible();
    await page
        .getByRole('textbox', { name: 'E-mail address' })
        .fill(`mate+${RUN}@example.com`);
    await page.getByRole('button', { name: 'Invite and finish' }).click();
    // It says to whom, so that a typing mistake is noticed.
    await expect(page.getByText(`mate+${RUN}@example.com`)).toBeVisible();
    await expect(
        page.getByRole('heading', { name: homeHeading('Sam') }),
    ).toBeVisible();
    await waitForMail(`mate+${RUN}@example.com`, /Sunny/);

    // A brand-new workspace's home: the first steps instead of empty
    // figures, ticked from what is there (the invitation counts).
    await expect(page.getByTestId('home-heading')).not.toContainText(
        'Nothing is waiting',
    );
    await expect(page.getByTestId('home-trial')).toBeVisible();
    const first = (key: string) => page.getByTestId(`first-step-${key}`);
    await expect(first('team')).toHaveAttribute('data-done', 'true');
    // A finished step still leads to its page.
    await expect(first('team').getByRole('link')).toHaveAttribute(
        'href',
        '/settings/team',
    );
    for (const key of ['number', 'message', 'contacts', 'campaign'])
        await expect(first(key)).toHaveAttribute('data-done', 'false');
    await expect(page.getByTestId('trend-figure')).toHaveCount(0);
    await expect(page.getByTestId('attention-row')).toHaveCount(0);

    // Signed in already: the sign-in page lets the person through.
    await page.goto(PLATFORM.platformUrl + '/login');
    await expect(page.getByTestId('first-steps')).toBeVisible();

    // The first contact: the first message starts on
    // its page, here with the way to the missing number.
    await page.goto(PLATFORM.platformUrl + '/contacts');
    await page.getByRole('button', { name: 'New contact' }).click();
    const contact = page.getByRole('dialog');
    await contact.getByLabel('Phone number').fill('+90 532 111 22 33');
    await contact.getByLabel('Name', { exact: true }).fill('Ece Örnek');
    await contact.getByRole('button', { name: 'Add contact' }).click();
    await expect(page.getByText('+905321112233').first()).toBeVisible();
    await page.getByTestId('write-to-contact').click();
    await expect(
        page
            .getByRole('dialog', { name: 'Send a WhatsApp message' })
            .getByRole('link', { name: 'Connect number' }),
    ).toHaveAttribute('href', '/settings/meta');

    // A second verification attempt with the used link is refused.
    await page.goto(link!);
    await expect(
        page.getByRole('heading', { name: 'Already verified' }),
    ).toBeVisible();
    // The welcome e-mail followed the verification, linking to the shared
    // host with the workspace named.
    const welcome = await waitForMail(
        PERSON.email,
        /Welcome to Messora|hoş geldiniz/i,
    );
    expect(welcome).toContain(`${shared}/?workspace=`);
});

test('a refused sign-up keeps what was typed, and a typo needs no new form', async ({
    page,
}) => {
    // A phone: the button is a screen below the top of the form.
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto(PLATFORM.platformUrl + '/signup');
    const fill = async (email: string) => {
        await page.getByLabel('Work e-mail').fill(email);
        await page.getByRole('button', { name: 'Create account' }).click();
    };
    await page.getByLabel('Full name').fill(PERSON.name);
    await page.getByLabel('Password', { exact: true }).fill(PERSON.password);
    await page.getByLabel('Company name').fill(COMPANY.name);
    await page.getByRole('checkbox').click();
    // An address with an account: one message, with the ways on.
    await fill('ari@example.com');
    await expect(page.getByText(/already exists/)).toHaveCount(1);
    await expect(
        page.getByRole('link', { name: 'Forgot your password?' }),
    ).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue(
        PERSON.password,
    );
    await expect(page.getByRole('checkbox')).toBeChecked();
    // Without a connection the form stays, too.
    await page.context().setOffline(true);
    await fill(`typo+${RUN}@example.com`);
    await expect(page.getByText(/No connection/)).toBeInViewport();
    await page.context().setOffline(false);
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByRole('link', { name: /Wrong address/ }).click();
    await expect(page.getByLabel('Full name')).toHaveValue(PERSON.name);
    await expect(page.getByLabel('Company name')).toHaveValue(COMPANY.name);
    await expect(page.getByLabel('Work e-mail')).toHaveValue(
        `typo+${RUN}@example.com`,
    );
});
