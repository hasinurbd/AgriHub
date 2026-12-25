import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { admin, as, buy, hold, open, prefs, sideways, watch } from './helpers';

const VIEWS = ['', 'orders', 'logistics', 'products', 'categories', 'warehouses', 'members', 'enquiries', 'reports', 'activity', 'settings', 'docs'];

for (const view of VIEWS) {
  for (const look of [{ theme: 'light', lang: 'en' }, { theme: 'dark', lang: 'bn' }]) {
    test(`admin ${view || 'dashboard'} is clean, ${look.theme} ${look.lang}`, async ({ page }, info) => {
      const problems = watch(page);
      if (info.project.name === 'admin-phone') await page.setViewportSize({ width: 390, height: 844 });
      await prefs(page, look);
      await admin(page, `/admin/${view}`);
      await expect(page.locator('h1').first()).toBeVisible();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForTimeout(600);
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
      expect(problems()).toEqual([]);
    });
  }
}

test('the console asks for a sign-in and comes back to the page that was wanted', async ({ page }) => {
  await prefs(page);
  await page.goto('/admin/orders');
  await expect(page).toHaveURL(/\/admin\/login\?redirect=/);
  await page.getByRole('button', { name: /sample administrator/i }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin\/orders/);
});

test('an order goes from confirmed to delivered, and the grower is paid', async ({ page }) => {
  test.setTimeout(60_000);
  await prefs(page);
  await as(page, 'buyer');
  const number = await buy(page, 'BATCH-2026-FRU-101', 100);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: /David Chowdhury/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();

  await admin(page, `/admin/orders?q=${number}`);
  const row = page.getByRole('row').filter({ hasText: number });
  await row.getByRole('button', { name: 'Confirm order' }).click();
  await row.getByRole('button', { name: 'Start packing' }).click();
  await row.getByRole('button', { name: 'Book a truck' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Truck number').fill('DHAKA METRO TA 11-2233');
  await form.getByRole('button', { name: /Book/ }).click();
  await row.getByRole('button', { name: 'Mark as left' }).click();
  await row.getByText(number).click();
  await hold(page, /Hold to mark as delivered/);
  await expect(page.getByRole('dialog').getByText(/Delivered/).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sign out' }).first().click();

  await open(page, `/track/${number}`);
  await expect(page.getByText(/Delivered/).first()).toBeVisible();
  await as(page, 'farmer');
  await open(page, '/farmer');
  // 420 kg from an older sample order and these 100 kg, at BDT 90.
  await expect(page.getByText('BDT 46,800')).toBeVisible();
  await page.getByRole('tab', { name: /^Orders/ }).click();
  await expect(page.getByText(number).first()).toBeVisible();
});

test('a message from the contact page reaches the enquiries desk', async ({ page }) => {
  await prefs(page);
  await open(page, '/contact');
  await page.getByLabel('Name', { exact: true }).fill('Rina Akter');
  await page.getByLabel(/e-?mail/i).first().fill('rina@example.com');
  await page.locator('form textarea').first().fill('Can you deliver 2 tonnes of potatoes to Cumilla on Sunday?');
  await page.locator('form').getByRole('button', { name: /send/i }).click();
  await admin(page, '/admin/enquiries');
  await expect(page.getByText('Rina Akter').first()).toBeVisible();
});
