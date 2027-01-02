import type { Browser } from '@playwright/test';
import { expect } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * Companies never bring an AI provider: every call uses the platform's
 * default key and model. The platform admin connects the fake provider
 * (the stack runs AI_FAKE_PROVIDER, scripts/e2e.sh) and makes its
 * fake-small the default.
 */
export async function useFakePlatformAI(browser: Browser, name: string) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/settings/ai');
    await page.getByTestId('ai-key-add').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Provider').click();
    await page.getByRole('option', { name: 'Fake (tests)' }).click();
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByLabel('API key').fill('fake-platform-key-e2e');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    const form = page
        .locator('form')
        .filter({ has: page.locator('#ai-default-provider') });
    await form.locator('#ai-default-provider').click();
    await page.getByRole('option', { name, exact: false }).click();
    await form.locator('#ai-default-model').click();
    await page.getByRole('option', { name: 'fake-small' }).click();
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Ora settings saved.')).toBeVisible();
    await ctx.close();
}

/** SQL that removes what useFakePlatformAI(…, name) set up. */
export function dropFakePlatformAI(name: string): string {
    return `UPDATE platform_settings SET value = value - 'default_provider_id' - 'default_model' WHERE key = 'ai_platform';
         DELETE FROM platform_ai_providers WHERE kind = 'fake' AND name = '${name}';`;
}
