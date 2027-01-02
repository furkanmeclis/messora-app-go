import { existsSync, writeFileSync } from 'node:fs';
import { expect, type Browser } from '@playwright/test';
import { PLATFORM, platformStateFile, signInAdmin } from '../e2e/platform';
import { totp } from '../e2e/totp';

/**
 * The platform admin's part of the content stack, once per stack: the
 * second factor (mandatory for platform admins) and the AI assistant's
 * model (the stack's fake provider), so the assistant answers in the
 * screenshots.
 */
export async function enableAssistant(browser: Browser) {
    const ctx = await browser.newContext({ locale: 'en-US' });
    const page = await ctx.newPage();
    try {
        if (!existsSync(platformStateFile())) {
            await page.goto(PLATFORM.adminUrl + '/login');
            await page.getByLabel('E-mail').fill(PLATFORM.email);
            await page
                .getByLabel('Password', { exact: true })
                .fill(PLATFORM.password);
            await page.getByRole('button', { name: 'Sign in' }).click();
            await expect(page).toHaveURL(/\/enroll$/);
            await page
                .getByRole('button', { name: 'Show the QR code' })
                .click();
            const secret = await page
                .getByTestId('totp-secret')
                .getAttribute('data-secret');
            await page.getByLabel('Digit 1 of 6').fill(totp(secret!));
            await page.getByRole('button', { name: 'Turn on' }).click();
            const codes = page.getByTestId('recovery-codes').locator('li');
            await expect(codes).toHaveCount(10);
            writeFileSync(
                platformStateFile(),
                JSON.stringify({
                    secret,
                    recovery: await codes.allInnerTexts(),
                }),
                { mode: 0o600 }, // the second factor: owner-only
            );
            await page
                .getByRole('link', { name: 'Continue to the panel' })
                .click();
            await expect(
                page.getByRole('heading', { name: 'Today' }),
            ).toBeVisible();
        } else {
            await signInAdmin(page);
        }
        await page.goto(PLATFORM.adminUrl + '/settings/ai');
        if (
            (await page
                .getByTestId('ai-key-row')
                .filter({ hasText: 'Fake' })
                .count()) === 0
        ) {
            await page.getByTestId('ai-key-add').click();
            const dialog = page.getByRole('dialog');
            await dialog.getByLabel('Provider').click();
            await page.getByRole('option', { name: 'Fake (tests)' }).click();
            await dialog.getByLabel('Name').fill('Messora AI');
            await dialog
                .getByLabel('API key')
                .fill('fake-content-assistant-key');
            await dialog.getByRole('button', { name: 'Save' }).click();
            await expect(dialog).toHaveCount(0);
        }
        const card = page.getByTestId('assistant-model-card');
        await card.getByLabel('Default key').click();
        await page
            .getByRole('option', { name: /Fake|Messora AI/ })
            .first()
            .click();
        await card.getByLabel('Model').click();
        await page.getByRole('option', { name: 'fake-small' }).click();
        await card.getByRole('button', { name: 'Save' }).click();
        await expect(page.getByText('Ora settings saved.')).toBeVisible();
    } finally {
        await ctx.close();
    }
}
