import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const uniqueZone = () => `e2e-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}.com`;

async function signIn(page: Page, password = 'demo1234') {
  await page.getByLabel('Username').fill('demo');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

async function login(page: Page) {
  await page.goto('/login');
  await signIn(page);
  await expect(page).toHaveURL(/\/route53\/v2\/hostedzones$/);
}

/** Creates a zone through the UI and leaves the browser on its details page. */
async function createZone(page: Page, name: string, description = '') {
  await page.goto('/route53/v2/hostedzones/create');
  await page.getByLabel('Domain name').fill(name);
  if (description) await page.getByLabel(/Description/).fill(description);
  await page.getByRole('button', { name: 'Create hosted zone' }).click();
  await expect(page.getByText(`${name} was successfully created.`)).toBeVisible();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

async function confirmDelete(page: Page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

test.describe('authentication', () => {
  test('redirects to sign-in, rejects bad password, then signs in', async ({ page }) => {
    await page.goto('/route53/v2/hostedzones');
    await expect(page).toHaveURL(/\/login/);
    await signIn(page, 'wrong-password');
    await expect(page.getByText('Incorrect username or password.')).toBeVisible();
    await signIn(page);
    await expect(page).toHaveURL(/\/route53\/v2\/hostedzones$/);
    await expect(page.getByRole('heading', { name: /^Hosted zones/ })).toBeVisible();
  });

  test('session survives reload and sign-out ends it', async ({ page }) => {
    await login(page);
    await page.reload();
    await expect(page.getByRole('heading', { name: /^Hosted zones/ })).toBeVisible();
    await page.getByRole('button', { name: 'demo' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/route53/v2/hostedzones');
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe('hosted zones', () => {
  test('lists seeded zones', async ({ page }) => {
    await login(page);
    await expect(page.getByRole('link', { name: 'example.com', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Production website' })).toBeVisible();
  });

  test('create, edit, search and delete a hosted zone', async ({ page }) => {
    const name = uniqueZone();
    await login(page);
    await createZone(page, name, 'e2e zone');
    await expect(page.getByRole('cell', { name: 'SOA', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'NS', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Edit hosted zone' }).click();
    await page.getByLabel(/Description/).fill('updated by e2e');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText(`${name} was successfully updated.`)).toBeVisible();

    await page.goto('/route53/v2/hostedzones');
    await page.getByPlaceholder('Filter hosted zones by property or value').fill(name);
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'example.com', exact: true })).toHaveCount(0);
    await expect(page.getByRole('cell', { name: 'updated by e2e' })).toBeVisible();

    await page.getByRole('radio', { name }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDelete(page);
    await expect(page.getByText(`${name} was successfully deleted.`)).toBeVisible();
    await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
  });

  test('shows a validation error for an invalid domain name', async ({ page }) => {
    await login(page);
    await page.goto('/route53/v2/hostedzones/create');
    await page.getByLabel('Domain name').fill('bad name');
    await page.getByRole('button', { name: 'Create hosted zone' }).click();
    await expect(page.getByText("'bad name' is not a valid domain name", { exact: true })).toBeVisible();
  });
});

test.describe('records', () => {
  test('create, filter, edit and delete records', async ({ page }) => {
    const zone = uniqueZone();
    await login(page);
    await createZone(page, zone);

    // A record (default type)
    await page.getByRole('button', { name: 'Create record' }).click();
    await page.getByLabel('Record name').fill('www');
    await page.getByLabel('Value').fill('192.0.2.44');
    await page.getByRole('button', { name: 'Create records' }).click();
    await expect(page.getByText(`Record www.${zone} was successfully created.`)).toBeVisible();
    await expect(page.getByRole('cell', { name: '192.0.2.44' })).toBeVisible();

    // Invalid value is rejected with the API message
    await page.getByRole('button', { name: 'Create record' }).click();
    await page.getByLabel('Record name').fill('bad');
    await page.getByLabel('Value').fill('999.1.1.1');
    await page.getByRole('button', { name: 'Create records' }).click();
    await expect(page.getByText("'999.1.1.1' is not a valid IPv4 address", { exact: true })).toBeVisible();

    // MX record via the type selector
    await page.getByLabel('Record name').fill('');
    await page.getByLabel('Record type').click();
    await page.getByRole('option', { name: /^MX/ }).click();
    await page.getByLabel('Value').fill('10 mail.example.net');
    await page.getByRole('button', { name: 'Create records' }).click();
    await expect(page.getByText(`Record ${zone} was successfully created.`)).toBeVisible();

    // Type filter
    await page.getByRole('button', { name: /Filter by type/ }).click();
    await page.getByRole('option', { name: 'MX', exact: true }).click();
    await expect(page.getByRole('cell', { name: '10 mail.example.net.' })).toBeVisible();
    await expect(page.getByRole('cell', { name: '192.0.2.44' })).toHaveCount(0);
    await page.getByRole('button', { name: /Filter by type/ }).click();
    await page.getByRole('option', { name: 'All types' }).click();

    // Text search
    await page.getByPlaceholder('Filter records by property or value').fill('www');
    await expect(page.getByRole('cell', { name: '192.0.2.44' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'SOA', exact: true })).toHaveCount(0);
    await page.getByPlaceholder('Filter records by property or value').fill('');

    // Deleting the zone is blocked while it has records
    await page.getByRole('button', { name: 'Delete zone' }).click();
    await confirmDelete(page);
    await expect(page.getByText(/non-required resource record sets/)).toBeVisible();

    // Edit via the record details panel
    await page.getByRole('checkbox', { name: `www.${zone} A` }).click();
    await page.getByRole('button', { name: 'Edit record' }).click();
    await page.getByLabel('TTL (seconds)').fill('60');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(`Record www.${zone} was successfully updated.`)).toBeVisible();
    await expect(page.getByRole('cell', { name: '60', exact: true })).toBeVisible();

    // Delete it
    await page.getByRole('checkbox', { name: `www.${zone} A` }).click();
    await page.getByRole('button', { name: 'Delete record' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('Successfully deleted 1 record.')).toBeVisible();
    await expect(page.getByRole('cell', { name: '192.0.2.44' })).toHaveCount(0);
  });
});

test('placeholder sections show a coming soon page', async ({ page }) => {
  await login(page);
  await page.getByRole('link', { name: 'Health checks' }).click();
  await expect(page.getByRole('heading', { name: 'Health checks' })).toBeVisible();
  await expect(page.getByText('Coming soon')).toBeVisible();
});

test.describe('zone files', () => {
  test('import a BIND zone file, then export it', async ({ page }) => {
    const zone = uniqueZone();
    await login(page);
    await createZone(page, zone);

    await page.getByRole('button', { name: 'Import zone file' }).click();
    await page
      .getByLabel('Zone file')
      .fill(`$ORIGIN ${zone}.\n$TTL 3600\n@ IN SOA ns1 hostmaster 1 7200 900 1209600 86400\nwww IN A 192.0.2.80\n    IN A 192.0.2.81\nmail 300 IN MX 10 mx1\n`);
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(page.getByText('Successfully imported 2 records.')).toBeVisible();
    await expect(page.getByRole('cell', { name: '192.0.2.81' })).toBeVisible();
    await expect(page.getByRole('cell', { name: `10 mx1.${zone}.` })).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export zone file' }).click();
    await page.getByRole('menuitem', { name: 'BIND zone file' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`${zone}.zone`);
    const text = await readFile((await file.path())!, 'utf8');
    expect(text).toContain(`$ORIGIN ${zone}.`);
    expect(text).toContain('192.0.2.81');
  });

  test('reports the failing line of an invalid zone file', async ({ page }) => {
    const zone = uniqueZone();
    await login(page);
    await createZone(page, zone);
    await page.getByRole('button', { name: 'Import zone file' }).click();
    await page.getByLabel('Zone file').fill('ok A 192.0.2.1\nbad A 999.1.1.1');
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(page.getByText("Line 2: '999.1.1.1' is not a valid IPv4 address", { exact: true })).toBeVisible();
  });
});

test('keyboard shortcuts: / focuses search, c opens create', async ({ page }) => {
  await login(page);
  await page.keyboard.press('/');
  await expect(page.getByPlaceholder('Filter hosted zones by property or value')).toBeFocused();
  // While typing in a field, shortcuts must not fire.
  await page.keyboard.type('c');
  await expect(page).toHaveURL(/\/hostedzones$/);
  await page.getByRole('heading', { name: /^Hosted zones/ }).click();
  await page.keyboard.press('c');
  await expect(page).toHaveURL(/\/hostedzones\/create$/);

  await page.goto('/route53/v2/hostedzones');
  await page.getByRole('link', { name: 'example.com', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'SOA', exact: true })).toBeVisible();
  await page.keyboard.press('c');
  await expect(page).toHaveURL(/\/records\/create$/);
});
