import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { homeHeading } from './regexp';

/**
 * The panel's realtime connection through Caddy to Centrifugo: it connects
 * with tokens from the API (the CSP allows the same-origin WebSocket) and
 * recovers by itself after Centrifugo restarts. Runs after identity.spec.ts,
 * which creates the agent signing in here.
 */

const AGENT = { email: 'ari@example.com', password: 'Another-strong-pass-73' };
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';

test('the panel reconnects after Centrifugo restarts', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
        // The browser logs the dropped socket while Centrifugo is down.
        if (m.type() === 'error' && !/WebSocket/i.test(m.text())) {
            errors.push(m.text());
        }
    });

    await page.goto('/login');
    await page.getByLabel('E-mail').fill(AGENT.email);
    await page.getByLabel('Password', { exact: true }).fill(AGENT.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Ari') }),
    ).toBeVisible();

    const bar = page.getByTestId('topbar');
    await expect(bar).toHaveAttribute('data-realtime', 'connected');
    // Record every state the panel goes through; reconnecting can be quick.
    await bar.evaluate((el) => {
        const seen: string[] = [];
        (window as unknown as { rtSeen: string[] }).rtSeen = seen;
        new MutationObserver(() =>
            seen.push(el.getAttribute('data-realtime') ?? ''),
        ).observe(el, { attributeFilter: ['data-realtime'] });
    });

    execFileSync(
        'docker',
        ['compose', '-p', PROJECT, 'restart', 'centrifugo'],
        {
            cwd: '../..',
            stdio: 'inherit',
        },
    );
    // No reload: the client notices the drop and reconnects with backoff.
    await expect
        .poll(
            () =>
                page.evaluate(
                    () => (window as unknown as { rtSeen: string[] }).rtSeen,
                ),
            {
                timeout: 30_000,
            },
        )
        .toContain('connecting');
    await expect(bar).toHaveAttribute('data-realtime', 'connected', {
        timeout: 60_000,
    });
    // The home says so only while the connection is down.
    await expect(page.getByTestId('realtime-state')).toHaveCount(0);
    expect(errors, 'browser errors').toEqual([]);

    // The restarted container's network interface gets its last address up to
    // two seconds later, and Chromium drops the requests under way whenever
    // an address changes (net::ERR_NETWORK_CHANGED). The next spec would open
    // its first page without some of its scripts: let the network settle.
    await page.waitForTimeout(5_000);
});
