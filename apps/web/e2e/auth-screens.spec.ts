import { expect, test, type Page } from '@playwright/test';

/**
 * The sign-in screens without an account: inline validation, the password
 * toggle and meter, the language switch, sign-up, and the states for
 * expired or broken links. signup.spec.ts follows a sign-up through the
 * verification e-mail.
 */

function watchErrors(page: Page) {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return () => expect(errors, 'browser errors').toEqual([]);
}

test('sign-in checks the fields before sending them', async ({ page }) => {
    const noErrors = watchErrors(page);
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByLabel('E-mail')).toBeFocused();

    await page.getByRole('button', { name: 'Sign in' }).click();
    const summary = page.getByRole('alert').filter({
        hasText: 'Check 2 fields before continuing',
    });
    await expect(summary).toBeVisible();
    await summary.getByRole('link', { name: 'Password' }).click();
    await expect(page.getByLabel('Password', { exact: true })).toBeFocused();

    await page.getByLabel('E-mail').fill('not-an-address');
    await page.getByLabel('Password', { exact: true }).fill('secret');
    await expect(
        page.getByText('Enter a valid e-mail address, like name@company.com.'),
    ).toBeVisible();

    // The eye button shows and hides what was typed.
    const password = page.getByLabel('Password', { exact: true });
    await expect(password).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(password).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(password).toHaveAttribute('type', 'password');

    await expect(
        page.getByRole('checkbox', { name: 'Keep me signed in' }),
    ).toBeChecked();
    noErrors();
});

test('the language switch changes the screens to Turkish and back', async ({
    page,
}) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Türkçe' }).click();
    await expect(
        page.getByRole('heading', { name: 'Giriş yap' }),
    ).toBeVisible();
    await expect(page.getByLabel('E-posta')).toBeVisible();
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('forgot password offers the form or explains why it cannot', async ({
    page,
}) => {
    await page.goto('/forgot-password');
    await expect(
        page.getByRole('heading', { name: 'Reset your password' }),
    ).toBeVisible();
    const form = page.getByRole('button', { name: 'Send reset link' });
    if (await form.isVisible()) {
        await page.getByLabel('E-mail').fill('someone@example.com');
        await form.click();
        await expect(page.getByText('Check your inbox')).toBeVisible();
        await page.getByRole('button', { name: 'Use another address' }).click();
        await expect(page.getByLabel('E-mail')).toBeVisible();
    } else {
        await expect(
            page.getByText('E-mail is not configured on this installation.'),
        ).toBeVisible();
    }
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(page).toHaveURL(/\/login$/);
});

test('forgot password takes the typed address along', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill('someone@example.com');
    const link = page.getByRole('link', { name: 'Forgot your password?' });
    test.skip(!(await link.isVisible()), 'no e-mail on this installation');
    await link.click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.getByLabel('E-mail')).toHaveValue('someone@example.com');
});

test('an expired reset link says so and offers a new one', async ({ page }) => {
    const noErrors = watchErrors(page);
    await page.goto('/reset-password?token=msr_not-a-real-token');
    const password = page.getByLabel('New password', { exact: true });
    await password.fill('short');
    await expect(page.getByText('7 more characters')).toBeVisible();
    await password.fill('Correct-horse-staple-91');
    await expect(page.getByText('Strength: strong')).toBeVisible();
    await page.getByRole('button', { name: 'Set new password' }).click();
    await expect(page.getByText('This reset link has expired')).toBeVisible();
    await page.getByRole('link', { name: 'Request a new link' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    noErrors();
});

test('a broken invitation link explains what to do', async ({ page }) => {
    await page.goto('/invite?token=msi_not-a-real-token');
    await expect(
        page.getByRole('heading', { name: 'This invitation does not work' }),
    ).toBeVisible();
    await expect(
        page.getByText('Ask an administrator for a new invitation.'),
    ).toBeVisible();
});

test('sign-up asks for no address and checks its fields', async ({ page }) => {
    const noErrors = watchErrors(page);
    await page.goto('/signup');
    await expect(
        page.getByRole('heading', { name: 'Start with Messora' }),
    ).toBeVisible();
    // Workspaces are used at the shared app host: no panel address to pick.
    await expect(page.getByLabel('Panel address')).toHaveCount(0);

    await page.getByLabel('Company name').fill('Easy Trade A.Ş.');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(
        page.getByText(/^Check \d+ fields before continuing:/),
    ).toBeVisible();
    await expect(page.getByText('Accept the terms to continue.')).toBeVisible();

    await page.getByLabel('Full name').fill('Ayşe Yılmaz');
    await page
        .getByLabel('Work e-mail')
        .fill(`ayse+${Date.now().toString(36)}@example.com`);
    await page
        .getByLabel('Password', { exact: true })
        .fill('Mavi-deniz-kahve-42');
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(
        page.getByRole('heading', { name: 'Check your e-mail' }),
    ).toBeVisible();
    noErrors();
});

test('a broken verification link says so and offers a new one', async ({
    page,
}) => {
    await page.goto('/verify-email?token=msv_not-a-real-token');
    await expect(page.getByText('This link does not work')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Send the link again' }),
    ).toBeVisible();
});

test('the code screen needs a pending sign-in', async ({ page }) => {
    await page.goto('/login/verify');
    await expect(page).toHaveURL(/\/login$/);
});

test('the pages let images and media load from the public-asset CDN', async ({
    request,
}) => {
    // docker-compose.e2e.yml gives the panel PUBLIC_ASSET_BASE_URL.
    const res = await request.get('/login');
    const csp = res.headers()['content-security-policy'] ?? '';
    const directive = (name: string) =>
        csp
            .split(';')
            .map((d) => d.trim())
            .find((d) => d.startsWith(name + ' ')) ?? '';
    expect(directive('img-src')).toContain('https://cdn.e2e.test');
    expect(directive('media-src')).toBe(
        "media-src 'self' blob: https://cdn.e2e.test",
    );
    expect(directive('connect-src')).not.toContain('cdn.e2e.test');
    expect(directive('script-src')).not.toContain('cdn.e2e.test');
});
