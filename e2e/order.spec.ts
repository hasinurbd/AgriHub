import { expect, test, type Page } from '@playwright/test';
import { admin, as, buy, open, prefs, watch } from './helpers';

const BATCH = 'BATCH-2026-VEG-105';

const stockLeft = async (page: Page) => {
  await open(page, `/marketplace/${BATCH}`);
  const text = await page.getByText(/[\d,]+ kg left/).first().innerText();
  return Number(text.match(/([\d,]+) kg left/)![1].replace(/,/g, ''));
};

test('an order takes stock, reaches every desk, and gives stock back when cancelled', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watch(page);
  await prefs(page);
  await as(page, 'buyer');
  const before = await stockLeft(page);
  const number = await buy(page, BATCH, 200, 'AGRI10');
  expect(await stockLeft(page)).toBe(before - 200);

  await open(page, `/track/${number}`);
  await expect(page.getByTestId('track-missing')).toHaveCount(0);
  await expect(page.getByText(number).first()).toBeVisible();

  await open(page, '/buyer');
  await expect(page.getByText(number).first()).toBeVisible();

  await admin(page, `/admin/orders?q=${number}`);
  await expect(page.getByRole('table')).toContainText(number);
  await expect(page.getByRole('table')).toContainText('16,515');

  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await as(page, 'buyer');
  await open(page, '/buyer');
  await page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel the order' }).click();
  await expect(page.getByText(/cancelled/i).first()).toBeVisible();
  expect(await stockLeft(page)).toBe(before);
  expect(problems()).toEqual([]);
});

test('a new buyer sees no one else\'s orders, and can sign back in', async ({ page }) => {
  await prefs(page);
  await open(page, '/register?role=buyer');
  await page.getByRole('radio', { name: /I buy/ }).check({ force: true });
  await page.getByLabel('Full name').fill('Test Buyer');
  await page.getByLabel('Shop or company').fill('Test Grocers');
  await page.getByLabel('E-mail').fill('buyer@example.com');
  await page.getByLabel('Mobile number').fill('01711-234567');
  await page.getByLabel(/Where|Address/).fill('House 1, Dhanmondi, Dhaka');
  await page.getByLabel(/NID or trade licence/).fill('1234567890');
  await page.getByLabel('Choose a password').fill('a-long-enough-one');
  await page.getByRole('button', { name: /open .*account|create/i }).click();
  await page.waitForURL((u) => u.pathname !== '/register');
  await open(page, '/buyer');
  await expect(page.getByText(/AGRI-ORD-/)).toHaveCount(0);

  await page.getByRole('button', { name: /Test Buyer/ }).click();
  await page.getByRole('button', { name: 'Sign out' }).or(page.getByRole('menuitem', { name: 'Sign out' })).first().click();
  await open(page, '/login');
  await page.getByLabel('E-mail').fill('buyer@example.com');
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('a-long-enough-one');
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  await expect(page.getByRole('button', { name: /Test Buyer/ })).toBeVisible();
});

test('two tabs share one cart, and a quantity is never guessed', async ({ context, page }) => {
  await prefs(page);
  const other = await context.newPage();
  await open(page, `/marketplace/${BATCH}`);
  await open(other, '/marketplace/BATCH-2026-VEG-107');
  for (const tab of [page, other]) await tab.getByRole('button', { name: /^Add \d+ kg to the cart/ }).click();
  await expect(page.getByRole('button', { name: 'Open cart (2)' })).toHaveCount(1);
  await expect(other.getByRole('button', { name: 'Open cart (2)' })).toHaveCount(1);

  const box = other.locator('main input[inputmode="numeric"]').first();
  await other.keyboard.press('Escape');
  await box.fill('12.5');
  await expect(other.getByText(/Whole kg only/)).toBeVisible();
  await expect(other.getByRole('button', { name: /^Add 125 kg/ })).toHaveCount(0);
});

test('each account keeps its own cart, and a new tab empties nobody’s', async ({ context, page }) => {
  await prefs(page);
  await open(page, `/marketplace/${BATCH}`);
  // Two sessions that end with their tabs, as with "Keep me signed in" off.
  const signIn = (tab: typeof page, email: string, id: number) =>
    tab.evaluate(([email, id]) => {
      localStorage.removeItem('agrihub_active_session_v1');
      sessionStorage.setItem('agrihub_active_session_v1', JSON.stringify({ id, role: 'buyer', full_name: String(email), email, is_demo: true, is_verified: true }));
    }, [email, id] as const).then(() => tab.reload());
  await signIn(page, 'first@example.com', 9001);
  await page.getByRole('button', { name: /^Add \d+ kg to the cart/ }).click();
  await expect(page.getByRole('button', { name: 'Open cart (1)' })).toHaveCount(1);

  const other = await context.newPage();
  await open(other, '/marketplace/BATCH-2026-VEG-107');
  await expect(other.getByRole('button', { name: 'Open cart (0)' })).toHaveCount(1);
  await signIn(other, 'second@example.com', 9002);
  await other.getByRole('button', { name: /^Add \d+ kg to the cart/ }).click();
  await expect(other.getByRole('button', { name: 'Open cart (1)' })).toHaveCount(1);

  await expect(page.getByRole('button', { name: 'Open cart (1)' })).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Open cart (1)' })).toHaveCount(1);
  const carts = await page.evaluate(() => ['first', 'second'].map((n) => JSON.parse(localStorage.getItem(`agrihub_cart_v1:${n}@example.com`) ?? '[]').map((i: any) => i.batchNumber)));
  expect(carts).toEqual([[BATCH], ['BATCH-2026-VEG-107']]);
});
