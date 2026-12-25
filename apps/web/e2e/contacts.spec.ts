import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { homeHeading } from './regexp';

/**
 * Contacts journey: add and edit a contact, group contacts, import a CSV
 * through the wizard, build a segment with a live count and export.
 *
 * Runs after identity.spec.ts (see playwright.config.ts). The owner's second
 * factor lives only in that spec, so this one signs in as a fresh manager:
 * it writes an invitation for a token it knows straight into the database
 * (exactly what the API stores: SHA-256 of the token) and accepts it in the
 * browser like any invitee.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const RUN = Date.now().toString(36);
const MANAGER = {
    name: 'Mira Manager',
    email: `mira+${RUN}@example.com`,
    password: 'Plenty-of-entropy-58',
};
// Numbers unique to this run (so the spec also passes on a kept stack);
// PREFIX matches exactly the contacts this spec creates.
const PREFIX = `+90555${String(Date.now() % 10_000).padStart(4, '0')}`;
const PHONE = (i: number) => `${PREFIX}${String(i).padStart(3, '0')}`;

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
            // Rows written here belong to tenant #1, the stack's only tenant
            // (the tenant_id column defaults to the session's app.tenant_id).
            'PGOPTIONS="-c app.tenant_id=00000000-0000-0000-0000-000000000001" psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
const errors: string[] = [];
let contactUrl = '';

test.beforeAll(async ({ browser }) => {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${MANAGER.email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = 'manager';`);

    context = await browser.newContext();
    page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(`/invite?token=${token}`);
    await expect(page.getByText('You were invited as Manager.')).toBeVisible();
    await page.getByLabel('Your name').fill(MANAGER.name);
    await page.getByLabel('Password', { exact: true }).fill(MANAGER.password);
    await page.getByRole('button', { name: 'Join' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Mira') }),
    ).toBeVisible();
});

test.afterAll(async () => {
    await context?.close();
});

test.afterEach(() => {
    expect(errors, 'browser errors').toEqual([]);
});

test('a manager adds a contact', async () => {
    await page
        .locator('[data-sidebar="sidebar"]')
        .getByRole('link', { name: 'Contacts' })
        .click();
    await expect(
        page.getByRole('heading', { name: 'Contacts', exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'New contact' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Phone number').fill('0555 abc 12');
    await dialog.getByRole('button', { name: 'Add contact' }).click();
    // The API's field error appears under the field.
    await expect(dialog.getByRole('alert')).toContainText(
        'Enter a valid phone number',
    );
    await dialog.getByLabel('Phone number').fill(PHONE(1));
    await dialog.getByLabel('Name', { exact: true }).fill('Ece Yılmaz');
    await dialog.getByLabel('E-mail').fill('ece@example.com');
    await dialog.getByRole('button', { name: 'Add contact' }).click();

    await expect(page).toHaveURL(/\/contacts\/[0-9a-f-]{36}$/);
    await expect(
        page.getByRole('heading', { name: 'Ece Yılmaz' }),
    ).toBeVisible();
    contactUrl = page.url();
    // A manager answers, but does not start conversations.
    await expect(page.getByTestId('write-to-contact')).toHaveCount(0);
});

test('the contact is edited, tagged, noted and opted out', async () => {
    await page.goto(contactUrl);
    // Folded until one is filled.
    await page.locator('summary', { hasText: 'Variables' }).click();
    await page.getByLabel('Variable 1').fill('Gold');
    const tags = page.getByRole('combobox', { name: 'Tags' });
    await tags.fill('vip');
    await tags.press('Enter');
    await page.getByRole('button', { name: 'Add field' }).click();
    await page.getByLabel('Custom field 1 name').fill('city');
    await page.getByLabel('Custom field 1 value').fill('İzmir');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Contact saved.')).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Variable 1')).toHaveValue('Gold');
    await expect(page.getByRole('list', { name: 'Chosen tags' })).toContainText(
        'vip',
    );
    await expect(page.getByLabel('Custom field 1 value')).toHaveValue('İzmir');

    await page.getByLabel('New note').fill('Prefers messages in the morning');
    await page.getByRole('button', { name: 'Add note' }).click();
    await expect(
        page.getByText('Prefers messages in the morning'),
    ).toBeVisible();

    // Consent is kept per category and changed by hand with a reason.
    const changeConsent = async (
        category: 'Marketing' | 'Service' | 'Both',
        status: string,
        reason?: string,
    ) => {
        await page.getByRole('button', { name: 'Change consent' }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('combobox', { name: 'Category' }).click();
        await page.getByRole('option', { name: category, exact: true }).click();
        await dialog.getByRole('combobox', { name: 'New status' }).click();
        await page.getByRole('option', { name: status, exact: true }).click();
        if (reason)
            await dialog
                .getByLabel(/^(Reason|How did they give permission)/)
                .fill(reason);
        await dialog.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(dialog).toHaveCount(0);
    };
    await changeConsent('Marketing', 'Opted out', 'Asked by phone');
    await expect(page.getByTestId('consent-marketing')).toHaveAttribute(
        'data-status',
        'opted_out',
    );
    await expect(page.getByTestId('consent-marketing')).toContainText(
        'Marketing: Opted out',
    );
    await expect(page.getByTestId('consent-service')).not.toHaveAttribute(
        'data-status',
        'opted_out',
    );
    await expect(
        page.getByTestId('consent-event').filter({ hasText: 'Asked by phone' }),
    ).toContainText('Opted out');

    // Turning a refusal round needs a reason.
    await changeConsent('Both', 'Opted in', 'Agreed in the shop');
    await expect(page.getByTestId('consent-marketing')).toHaveAttribute(
        'data-status',
        'opted_in',
    );
    await expect(page.getByTestId('consent-service')).toHaveAttribute(
        'data-status',
        'opted_in',
    );
});

test('two tabs keep what the other one saved', async () => {
    await page.goto(contactUrl);
    const other = await context.newPage();
    await other.goto(contactUrl);
    await other.getByLabel('Variable 2').fill('from the other tab');
    await other.getByLabel('Custom field 1 value').fill('Bursa');
    await other.getByRole('button', { name: 'Save changes' }).click();
    await expect(other.getByText('Contact saved.')).toBeVisible();
    await other.close();

    await page.getByLabel('Variable 3').fill('from this tab');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Contact saved.')).toBeVisible();
    await expect(page.getByLabel('Variable 2')).toHaveValue(
        'from the other tab',
    );
    await expect(page.getByLabel('Variable 3')).toHaveValue('from this tab');
    await expect(page.getByLabel('Custom field 1 value')).toHaveValue('Bursa');
});

test('contacts are listed and filtered by consent', async () => {
    const q = encodeURIComponent(PHONE(1));
    await page.goto(`/contacts?q=${q}&marketing_consent=opted_in`);
    const row = page.getByTestId('contact-row');
    await expect(row).toHaveCount(1);
    await expect(
        row.getByTestId('contact-consent').getByTestId('consent-marketing'),
    ).toHaveAttribute('data-status', 'opted_in');
    await expect(
        page.getByTestId('active-filter-marketing_consent'),
    ).toContainText('Marketing consent: Opted in');
    await page.goto(`/contacts?q=${q}&marketing_consent=opted_out`);
    await expect(
        page.getByText('Nothing matches', { exact: true }),
    ).toBeVisible();
});

test('a CSV file is imported through the wizard', async () => {
    await page.goto('/contacts/import');
    const csv = [
        'Phone,Full name,E-mail,Tags,City',
        `${PHONE(2)},Ali Veli,ali@example.com,vip;istanbul,Istanbul`,
        `${PHONE(3)},Ayşe Kaya,,vip,Ankara`,
        'not-a-phone,Broken Row,,,',
    ].join('\n');
    // The file input only reacts once the page has hydrated: retry until
    // the chosen file shows up.
    await page.waitForLoadState('networkidle');
    await expect(async () => {
        await page.locator('input[type="file"]').setInputFiles({
            name: `customers-${RUN}.csv`,
            mimeType: 'text/csv',
            buffer: Buffer.from(csv),
        });
        await expect(
            page.getByText(`customers-${RUN}.csv`).first(),
        ).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Upload and continue' }).click();

    await expect(page).toHaveURL(/\/contacts\/import\/[0-9a-f-]{36}$/);
    await expect(
        page.getByText('3 rows found.', { exact: false }),
    ).toBeVisible();
    // Phone, name, e-mail and tags are recognised; City becomes a custom field.
    await expect(
        page.getByRole('combobox', { name: 'Import column Phone as' }),
    ).toHaveText('Phone number');
    await expect(
        page.getByRole('combobox', { name: 'Import column City as' }),
    ).toHaveText('Custom field');
    await expect(
        page.getByLabel('Custom field name for column City'),
    ).toHaveValue('city');
    const extra = page.getByRole('combobox', {
        name: 'Tag every imported contact',
    });
    await extra.fill('imported');
    await extra.press('Enter');
    // The file is checked before anything is imported.
    const check = page.getByTestId('import-check');
    await expect(check).toContainText('2 new contacts');
    await expect(check).toContainText('1 faulty row');
    await expect(check).toContainText('Line 4:');
    await page.getByRole('button', { name: 'Start import' }).click();

    await expect(page.getByTestId('import-status')).toHaveText(
        'Some rows failed',
        { timeout: 60_000 },
    );
    await expect(page.getByTestId('import-faults')).toContainText('Line 4:');
    await expect(page.getByTestId('import-created')).toHaveText('2');
    await expect(page.getByTestId('import-failed')).toHaveText('1');
    const [report] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('link', { name: 'Download failed rows' }).click(),
    ]);
    const text = await readFile((await report.path())!, 'utf8');
    expect(text).toContain('not-a-phone');

    await page
        .getByRole('link', { name: 'Contacts added by this import' })
        .click();
    await expect(page.getByTestId('active-filter-import_id')).toBeVisible();
    await expect(page.getByTestId('contact-row')).toHaveCount(2);
    // The list follows the search while typing; accents do not matter.
    await page.getByLabel('Search', { exact: true }).pressSequentially('ayse');
    await expect(page.getByTestId('contact-row')).toHaveCount(1);
    await expect(page.getByTestId('contact-row')).toContainText('imported');
    await expect(page.getByTestId('contact-row')).toContainText('Ayşe Kaya');
});

test('contacts are added to a group in bulk', async () => {
    await page.goto('/contacts/groups');
    // An empty table offers the same button in its body.
    await page.getByRole('button', { name: 'New group' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name', { exact: true }).fill(`Newsletter ${RUN}`);
    await dialog.getByRole('button', { name: 'Create group' }).click();
    await expect(
        page.getByRole('cell', { name: `Newsletter ${RUN}`, exact: true }),
    ).toBeVisible();

    await page.goto(`/contacts?q=${encodeURIComponent(PREFIX)}`);
    await expect(page.getByTestId('contact-row')).toHaveCount(3);
    // Bulk action bar: select the page, add everyone to the group.
    await page
        .getByRole('checkbox', { name: 'Select all on this page' })
        .click();
    await expect(page.getByText('3 selected').first()).toBeVisible();
    await page.getByRole('button', { name: 'Add to group' }).click();
    const picker = page.getByRole('dialog').filter({ hasText: 'Add to group' });
    await picker.getByRole('combobox', { name: 'Group' }).click();
    await page.getByRole('option', { name: `Newsletter ${RUN}` }).click();
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(
        page.getByText(`Added 3 contacts to Newsletter ${RUN}.`),
    ).toBeVisible();

    await page.goto('/contacts/groups');
    await expect(
        page.getByRole('link', {
            name: `3 members of Newsletter ${RUN}; show them`,
        }),
    ).toBeVisible();
});

test('a segment shows its live count and is saved', async () => {
    await page.goto('/contacts/segments');
    await page.getByRole('link', { name: 'New segment' }).click();
    await page.getByLabel('Name', { exact: true }).fill(`VIP ${RUN}`);
    // The first rule is "Tag has …"; Enter takes the suggested tag.
    await page.getByRole('combobox', { name: 'Tag name' }).fill('vi');
    await page.getByRole('combobox', { name: 'Tag name' }).press('Enter');
    // Narrow it to the contacts of this run with a nested rule group.
    await page.getByRole('button', { name: 'Add rule group' }).click();
    await expect(page.getByTestId('segment-group')).toHaveCount(2);
    const second = page.getByTestId('segment-rule').nth(1);
    await second.getByRole('combobox', { name: 'Field' }).click();
    await page.getByRole('option', { name: 'Phone number' }).click();
    await second.getByRole('combobox', { name: /Condition on/ }).click();
    await page.getByRole('option', { name: 'starts with' }).click();
    await second.getByLabel('Value', { exact: true }).fill(PREFIX);

    await expect(page.getByTestId('segment-count')).toHaveText('3');
    await page.getByRole('button', { name: 'Save segment' }).click();
    await expect(page).toHaveURL(/\/contacts\/segments\/[0-9a-f-]{36}$/);
    await expect(page.getByText('3 contacts match right now.')).toBeVisible();
});

test('choosing a colour keeps the tag dialog open until it is saved', async () => {
    await page.goto('/contacts/tags');
    const editVip = async () => {
        await page
            .getByRole('button', { name: 'Actions for vip', exact: true })
            .click();
        await page.getByRole('menuitem', { name: 'Edit' }).click();
    };
    await editVip();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Green' }).click();
    await expect(dialog.getByRole('radio', { name: 'Green' })).toBeChecked();
    // A click on the dialog is not a click on the table row behind it.
    await dialog.getByText('Colour', { exact: true }).click();
    await expect(page).toHaveURL(/\/contacts\/tags$/);
    await dialog.getByRole('button', { name: 'Save tag' }).click();
    await expect(dialog).toBeHidden();
    await editVip();
    await expect(dialog.getByRole('radio', { name: 'Green' })).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
});

test('renaming a tag to an existing name offers to merge them', async () => {
    await page.goto('/contacts/tags');
    await page
        .getByRole('button', { name: 'Actions for istanbul', exact: true })
        .click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name', { exact: true }).fill('x'.repeat(61));
    await dialog.getByRole('button', { name: 'Save tag' }).click();
    await expect(dialog.getByRole('alert')).toContainText('60');
    await dialog.getByLabel('Name', { exact: true }).fill('VİP');
    await dialog.getByRole('button', { name: 'Save tag' }).click();
    await dialog.getByRole('button', { name: 'Merge with vip' }).click();
    await expect(page.getByText('Tags merged.')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Actions for istanbul' }),
    ).toHaveCount(0);
});

test('recording consent in bulk needs a reason and keeps refusals', async () => {
    sql(
        `UPDATE contacts SET marketing_consent = 'opted_out' WHERE name = 'Ali Veli';`,
    );
    await page.goto(`/contacts?q=${encodeURIComponent(PREFIX)}`);
    await page
        .getByRole('checkbox', { name: 'Select all on this page' })
        .click();
    await page.getByRole('button', { name: 'More' }).click();
    // Escape closes the menu, not the selection.
    await page.keyboard.press('Escape');
    await expect(page.getByText('3 selected').first()).toBeVisible();
    await page.getByRole('button', { name: 'More' }).click();
    await page
        .getByRole('menuitem', { name: 'Record marketing consent' })
        .click();
    const dialog = page.getByRole('dialog');
    await dialog
        .getByRole('button', { name: 'Record marketing consent' })
        .click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog
        .getByLabel('How did they give permission?')
        .fill('Signed the form');
    await dialog
        .getByRole('button', { name: 'Record marketing consent' })
        .click();
    await expect(
        page.getByText('1 contact had refused marketing messages'),
    ).toBeVisible();
    await expect(page.getByTestId('kept-contacts')).toHaveText('Ali Veli');
});

test('two contacts are merged from the list', async () => {
    await page.goto(`/contacts?q=${encodeURIComponent(PREFIX)}`);
    await page.getByRole('checkbox', { name: 'Select Ali Veli' }).click();
    await page.getByRole('checkbox', { name: 'Select Ayşe Kaya' }).click();
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('menuitem', { name: 'Merge' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: /Ayşe Kaya/ }).click();
    await dialog.getByRole('button', { name: 'Merge' }).click();
    await expect(page.getByText('Contacts merged.')).toBeVisible();
    await expect(page.getByTestId('contact-row')).toHaveCount(2);
    await expect(page.getByText('Ali Veli')).toHaveCount(0);
});

test('the filtered list exports as CSV', async () => {
    await page.goto(`/contacts?q=${encodeURIComponent(PREFIX)}`);
    await page.getByRole('button', { name: 'Export' }).click();
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('menuitem', { name: 'CSV (.csv)' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('messora-contacts.csv');
    const text = await readFile((await download.path())!, 'utf8');
    const lines = text.trim().split('\n');
    expect(lines[0]).toMatch(/^Phone,Name,/);
    expect(lines).toHaveLength(3);
    expect(text).toContain(PHONE(3));
});
