import { expect, type Page } from '@playwright/test';

/** Everything that would show up red in the browser console, collected from the first request on. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('response', (r) => {
    // `vite preview` serves no functions, so the assistant's endpoint is expected to be missing.
    if (r.status() >= 400 && !new URL(r.url()).pathname.startsWith('/api/')) problems.push(`${r.status()} ${r.url()}`);
  });
  return () => problems.filter((p) => !/\/api\//.test(p) && !/console: Failed to load resource/.test(p));
}

export async function prefs(page: Page, { theme = 'light', lang = 'en', view = 'flat' } = {}) {
  await page.addInitScript(
    ([t, l, v]) => {
      if (sessionStorage.getItem('e2e_prefs')) return;
      sessionStorage.setItem('e2e_prefs', '1');
      localStorage.setItem('agrihub_theme', t);
      localStorage.setItem('agrihub_lang', l);
      localStorage.setItem('agrihub_view', v); // drawing in 3D is slow without a graphics card
    },
    [theme, lang, view]
  );
}

export async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('h1').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** How far the page can be pushed sideways; anything over 0 is a layout fault. */
export const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Press the way a finger does: down, wait out the ring, up. */
export async function hold(page: Page, name: RegExp) {
  const button = page.getByRole('button', { name });
  await button.scrollIntoViewIfNeeded();
  await button.hover();
  await page.mouse.down();
  await page.waitForTimeout(1300);
  await page.mouse.up();
}

export async function as(page: Page, who: 'farmer' | 'buyer' | 'carrier') {
  await open(page, '/login');
  await page.getByRole('button', { name: `Use the ${who} login` }).click();
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

/** The real administrator's password is not in this public code. The test browser gets a password of its own for that account. */
const TEST_ADMIN = { id: 1, role: 'admin', full_name: 'System Administrator', email: 'admin@agrihub.com', phone: '+880 1700-000001', business_name: 'AgriHub Central HQ', address: 'Dhaka', is_verified: true, passwords: ['only-in-this-test-browser'] };
export const giveAdmin = (page: Page) =>
  page.addInitScript((account) => {
    const all = JSON.parse(localStorage.getItem('agrihub_demo_users') || '[]');
    if (!all.some((a: { email: string }) => a.email === account.email)) localStorage.setItem('agrihub_demo_users', JSON.stringify([...all, account]));
  }, TEST_ADMIN);
export async function fillAdmin(page: Page) {
  await page.locator('form input[type="email"]').fill(TEST_ADMIN.email);
  await page.locator('form input[type="password"]').fill(TEST_ADMIN.passwords[0]);
}

export async function admin(page: Page, path: string) {
  await giveAdmin(page);
  await page.goto('/admin/login');
  await fillAdmin(page);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL(/\/admin(?!\/login)/);
  await page.goto(path);
}

export async function buy(page: Page, batch: string, kilos: number, coupon?: string) {
  await open(page, `/marketplace/${batch}`);
  await page.getByRole('spinbutton').or(page.getByRole('textbox', { name: /quantity|how much/i })).first().fill(String(kilos));
  await page.getByRole('button', { name: `Add ${kilos} kg to the cart` }).click();
  const sheet = page.getByRole('dialog');
  if (!(await sheet.isVisible())) await page.getByRole('button', { name: /^Open cart/ }).click();
  if (coupon) {
    await sheet.getByLabel('Coupon').fill(coupon);
    await sheet.getByRole('button', { name: 'Apply' }).click();
  }
  await sheet.getByRole('button', { name: /Delivery and payment|Continue|Next/ }).click();
  await hold(page, /Hold to place the order/);
  await expect(sheet.getByText('Your order number', { exact: true })).toBeVisible();
  return (await sheet.innerText()).match(/AGRI-ORD-\d{4}-\d+/)![0];
}
