import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { homeHeading } from './regexp';

/**
 * The command palette (⌘K): workspace search through the search engine,
 * Turkish letters optional, keyboard navigation, contextual actions and
 * quick actions. Needs identity.spec.ts to have run first: the user below
 * reuses the agent's password hash, like campaigns.spec.ts.
 *
 * Indexing is asynchronous (database trigger → search outbox → worker →
 * Meilisearch), so the spec polls the panel's search route until the new
 * contact is found before it types in the palette.
 *
 * E2E_SHOTS_DIR, when set, receives screenshots of the palette.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS_DIR ?? '';
const USER = { email: 'sena@example.com', password: 'Another-strong-pass-73' };
const PERMISSIONS = [
    'search.read',
    'contacts.read',
    'contacts.create',
    'conversations.read',
    'channels.read',
    'templates.read',
    'campaigns.read',
    'campaigns.create',
    'segments.read',
];
// Unique per run so the spec can be repeated on a kept stack; letters
// only, so it is a word of its own in the contact's name.
const RUN = Date.now()
    .toString(36)
    .replace(/[0-9]/g, (d) => 'abcdefghij'[Number(d)] ?? 'x');
const TAG = String(Date.now()).slice(-6);
const NAME = `Oğuz ${RUN}`;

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
            // Rows written here belong to tenant #1, the stack's only tenant.
            'PGOPTIONS="-c app.tenant_id=00000000-0000-0000-0000-000000000001" psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

async function shot(page: Page, name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

async function signIn(page: Page) {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(USER.email);
    await page.getByLabel('Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Sena') }),
    ).toBeVisible();
}

function watchErrors(page: Page) {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return () => expect(errors, 'browser errors').toEqual([]);
}

async function openPalette(page: Page) {
    await page.keyboard.press('ControlOrMeta+k');
    const palette = page.getByTestId('command-palette');
    await expect(palette).toBeVisible();
    return palette;
}

test.describe.configure({ mode: 'serial' });

let contactId = '';

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(
        hash,
        'identity.spec.ts must run first (it creates ari@example.com)',
    ).toMatch(/^\$argon2id\$/);
    sql(`
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_search', 'Search (E2E)', 26)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['${PERMISSIONS.join("','")}']) k ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${USER.email}', 'Sena Search', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
    contactId = sql(
        `INSERT INTO contacts (phone_e164, name) VALUES ('+90532${TAG}9', '${NAME}') RETURNING id;`,
    );
    expect(contactId).toMatch(/^[0-9a-f-]{36}$/);
});

test('⌘K finds a contact by its Turkish name, with or without Turkish letters', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page);

    // The contact reaches the index within a few seconds.
    await expect
        .poll(
            async () => {
                const r = await page.request.get(
                    `/bff/search?q=${encodeURIComponent(`oguz ${RUN}`)}&types=contacts`,
                );
                if (!r.ok()) return `status ${r.status()}`;
                const body = (await r.json()) as {
                    data: { groups: { hits: { id: string }[] }[] };
                };
                return body.data.groups
                    .flatMap((g) => g.hits)
                    .some((h) => h.id === contactId)
                    ? 'found'
                    : 'missing';
            },
            { timeout: 30_000, intervals: [500, 1000, 2000] },
        )
        .toBe('found');

    // Empty palette: suggestions, quick actions and pages.
    const palette = await openPalette(page);
    await expect(
        palette.getByRole('option', { name: /New campaign/ }),
    ).toBeVisible();
    await shot(page, 'palette-empty-quick-actions');

    const input = palette.getByRole('combobox', { name: 'Search' });
    await input.fill('oğuz');
    const hit = palette.getByRole('option', { name: new RegExp(NAME) });
    await expect(hit).toBeVisible();
    await expect(palette.getByText('Contacts', { exact: true })).toBeVisible();
    // The matched part is highlighted.
    await expect(hit.locator('mark').first()).toHaveText(/Oğuz/i);
    await shot(page, 'palette-results-light');

    // Plain letters find the same contact.
    await input.fill(`oguz ${RUN}`);
    await expect(hit).toBeVisible();

    // → shows what can be done with the hit; ← goes back.
    await expect(hit).toHaveAttribute('aria-selected', 'true');
    await input.press('ArrowRight');
    await expect(
        palette.getByRole('option', { name: 'Add to a campaign' }),
    ).toBeVisible();
    await expect(
        palette.getByRole('option', { name: 'Copy the phone number' }),
    ).toBeVisible();
    await shot(page, 'palette-contextual-actions');
    await input.press('ArrowLeft');
    await expect(hit).toBeVisible();

    // Enter opens the contact; the search is remembered.
    await input.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/contacts/${contactId}$`));
    await expect(
        page.getByRole('heading', { name: NAME, level: 1 }),
    ).toBeVisible();

    const again = await openPalette(page);
    await expect(again.getByText('Recent searches')).toBeVisible();
    await expect(
        again.getByRole('option', { name: `oguz ${RUN}` }),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    // Dark mode and a phone-sized screen.
    await page.emulateMedia({ colorScheme: 'dark' });
    const dark = await openPalette(page);
    await dark.getByRole('combobox', { name: 'Search' }).fill('oğuz');
    await expect(
        dark.getByRole('option', { name: new RegExp(NAME) }),
    ).toBeVisible();
    await shot(page, 'palette-results-dark');
    await page.keyboard.press('Escape');
    await page.emulateMedia({ colorScheme: 'light' });

    await page.setViewportSize({ width: 390, height: 844 });
    const mobile = await openPalette(page);
    await mobile.getByRole('combobox', { name: 'Search' }).fill('oguz');
    await expect(
        mobile.getByRole('option', { name: new RegExp(NAME) }),
    ).toBeVisible();
    await shot(page, 'palette-mobile');
    await page.keyboard.press('Escape');
    noErrors();
});

test('a group is found and can be sent a campaign', async ({ page }) => {
    const noErrors = watchErrors(page);
    const name = `Işık grubu ${RUN}`;
    const id = sql(
        `INSERT INTO contact_groups (name) VALUES ('${name}') RETURNING id;`,
    );
    await signIn(page);
    await expect
        .poll(
            async () => {
                const r = await page.request.get(
                    `/bff/search?q=${encodeURIComponent(`isik ${RUN}`)}&types=groups`,
                );
                if (!r.ok()) return `status ${r.status()}`;
                return (await r.text()).includes(id) ? 'found' : 'missing';
            },
            { timeout: 30_000, intervals: [500, 1000, 2000] },
        )
        .toBe('found');

    const palette = await openPalette(page);
    const input = palette.getByRole('combobox', { name: 'Search' });
    await input.fill(`isik ${RUN}`);
    const hit = palette.getByRole('option', { name: new RegExp(name) });
    await expect(hit).toBeVisible();
    await hit.hover();
    await hit.getByRole('button', { name: 'More actions' }).click();
    await palette.getByRole('option', { name: 'Send a campaign' }).click();
    await expect(page).toHaveURL(new RegExp(`/campaigns/new\\?group=${id}$`));
    noErrors();
});

test('the "New campaign" quick action opens the wizard, which saves a draft', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('E2E Search ${TAG}', '9101${TAG}', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name,
                                              quality_rating, messaging_limit)
                   SELECT id, '9102${TAG}', '+1 556 ${TAG}', 'E2E Search Shop', 'GREEN', 'TIER_1K' FROM a
                   RETURNING account_id)
        INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
        SELECT account_id, 'e2e-search-${TAG}', 'e2e_search_hello', 'en_US', 'MARKETING', 'APPROVED',
               '[{"type":"BODY","text":"Hello from the search spec."}]'::jsonb
        FROM n;`);
    await signIn(page);

    const palette = await openPalette(page);
    const input = palette.getByRole('combobox', { name: 'Search' });
    await input.fill('new campaign');
    const action = palette.getByRole('option', { name: /New campaign/ });
    await expect(action).toBeVisible();
    await shot(page, 'palette-quick-action');
    await action.click();
    await expect(page).toHaveURL(/\/campaigns\/new$/);

    const name = `E2E palette draft ${TAG}`;
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByRole('combobox', { name: 'Sender' }).click();
    await page.getByRole('option', { name: new RegExp(`556 ${TAG}`) }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('combobox', { name: 'Template' }).click();
    await page.getByRole('option', { name: /e2e_search_hello/ }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    // A template without variables has nothing to fill in step 3.
    await expect(
        page.getByRole('heading', { name: '3. Variables' }),
    ).toBeVisible();
    await expect(
        page.getByText('This template has no variables.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(
        page.getByRole('heading', { name: '4. Audience' }),
    ).toBeVisible();
    await page.getByRole('radio', { name: 'All contacts' }).check();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(
        page.getByRole('heading', { name: '5. Review' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId('campaign-status')).toHaveAttribute(
        'data-status',
        'draft',
    );
    expect(sql(`SELECT status FROM campaigns WHERE name = '${name}'`)).toBe(
        'draft',
    );
    noErrors();
});

test('a template hit opens the template; an unknown id shows the list and a toast', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    // The template of the previous test; hits link to /templates?id=<id>.
    const id = sql(
        `SELECT id FROM message_templates WHERE meta_template_id = 'e2e-search-${TAG}'`,
    );
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    await signIn(page);

    await page.goto(`/templates?id=${id}`);
    // The details open beside the list, which stays in use.
    const details = page.getByTestId('template-panel');
    await expect(
        details.getByRole('heading', { name: 'e2e_search_hello' }),
    ).toBeVisible();
    await expect(page.getByTestId('template').first()).toBeVisible();
    // The address names the open template, so it can be shared and survives a
    // reload; closing the details drops it.
    await page.reload();
    await expect(
        details.getByRole('heading', { name: 'e2e_search_hello' }),
    ).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/templates\\?id=${id}$`));
    // The panel takes the focus once the page is ready for keys.
    await expect(details.locator(':focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(details).toBeHidden();
    await expect(page).toHaveURL(/\/templates$/);

    await page.goto('/templates?id=00000000-0000-4000-8000-000000000000');
    await expect(page.getByText('That record was not found.')).toBeVisible();
    await expect(page.getByTestId('template').first()).toBeVisible();
    noErrors();
});
