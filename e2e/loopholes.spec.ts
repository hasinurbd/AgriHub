import { expect, test, type Page } from '@playwright/test';
import { admin, as, hold, open, prefs, watch } from './helpers';

const BATCH = 'BATCH-2026-VEG-105';

/** Changes one stored lot, as if time had passed or somebody had edited it. */
const editLot = (page: Page, batch: string, change: Record<string, unknown>) =>
  page.evaluate(([batch, change]) => new Promise<void>((done, fail) => {
    indexedDB.databases().then((all) => {
      const req = indexedDB.open(all.find((d) => /agrihub/i.test(d.name!))!.name!);
      req.onerror = () => fail(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('products', 'readwrite'), store = tx.objectStore('products');
        store.index('batchNumber').get(batch as string).onsuccess = (e: any) => store.put({ ...e.target.result, ...(change as object) });
        tx.oncomplete = () => { req.result.close(); done(); };
      };
    });
  }), [batch, change] as const);

const signedIn = (page: Page) => page.evaluate(() => Boolean(localStorage.getItem('agrihub_active_session_v1') ?? sessionStorage.getItem('agrihub_active_session_v1')));

test('a sample login fills in the form and waits', async ({ page }) => {
  await prefs(page);
  await open(page, '/login');
  const form = page.locator('form');
  for (const [who, email] of [['farmer', /@/], ['carrier', /@/], ['buyer', /@/]] as const) {
    await page.getByRole('button', { name: `Use the ${who} login` }).click();
    await expect(form.getByLabel('E-mail')).toHaveValue(email);
    await expect(page.getByText(`The sample ${who} is filled in.`)).toBeVisible();
    expect(await signedIn(page)).toBe(false);
  }
  await expect(page).toHaveURL(/\/login$/);
  await form.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/buyer$/);

  // Going back to the sign-in page says who is signed in; it does not throw anybody into a workspace.
  await open(page, '/login');
  await expect(page.getByRole('heading', { name: 'You are signed in' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).last().click();
  await expect(form).toBeVisible();

  // The way in from a workspace ends at the same form.
  await open(page, '/farmer');
  await page.getByRole('link', { name: 'Try the sample account' }).click();
  await expect(form.getByLabel('E-mail')).toHaveValue(/@/);
  expect(await signedIn(page)).toBe(false);
  await open(page, '/admin/login');
  await page.getByRole('button', { name: 'Use the sample administrator' }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  expect(await signedIn(page)).toBe(false);
});

test('the demo can be played by hand, and by itself', async ({ page }) => {
  test.setTimeout(75_000);
  const problems = watch(page);
  await prefs(page);
  await open(page, '/demo');
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await page.getByLabel('Price per kilo').fill('60');
  await next.click();
  await page.getByLabel('How much?').fill('240');
  await expect(page.getByText('BDT 15,570')).toBeVisible(); // 14,400 + 450 delivery + 720 VAT
  await next.click();
  await page.getByRole('button', { name: 'Start the truck' }).click();
  await page.getByRole('button', { name: 'Leave the door open' }).click();
  await expect(page.getByText(/Too warm!/)).toBeVisible();
  await page.getByRole('button', { name: 'Close the door' }).click();
  await expect(page.getByText('Arrived in Dhaka.')).toBeVisible({ timeout: 15_000 });
  await next.click();
  await hold(page, /Hold to hand over/);
  await expect(page.getByText('Delivered. The farmer has been paid.')).toBeVisible();
  await next.click();
  await expect(page.getByText('The load got warm, and it was written down')).toBeVisible();

  await page.getByRole('button', { name: 'Play it for me' }).click();
  await expect(page.locator('[aria-current="step"]')).toHaveText('Farmer');
  await expect(page.locator('[aria-current="step"]')).toHaveText('Done', { timeout: 45_000 });
  expect(problems()).toEqual([]);
});

test('farmers and carriers cannot order', async ({ page }) => {
  await prefs(page);
  await as(page, 'farmer');
  await open(page, `/marketplace/${BATCH}`);
  await page.getByRole('button', { name: 'Order now' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText(/Farmer and carrier accounts cannot order/)).toBeVisible();
  await expect(sheet.getByRole('button', { name: /Hold to place/ })).toHaveCount(0);
});

test('a lot past its sell-by date is not sold, even from a cart', async ({ page }) => {
  await prefs(page);
  await open(page, `/marketplace/${BATCH}`);
  await page.getByRole('button', { name: /^Add \d+ kg to the cart/ }).click();
  // Re-dated by its farmer, so it is not one of the untouched samples that are picked again.
  await editLot(page, BATCH, { harvestDate: '2026-01-02', expiryDate: '2026-01-05' });
  await page.reload();
  await expect(page.getByText(/past its sell-by date/)).toBeVisible();
  await page.getByRole('button', { name: /^Open cart/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Delivery and payment/ })).toBeDisabled();
  await open(page, '/marketplace?q=Bogura%20Red%20Tomatoes');
  await expect(page.locator(`a[href*="${BATCH}"]`)).toHaveCount(0);
});

test('two people ordering at the same moment get two numbers, and the stock adds up', async ({ context, page }) => {
  await prefs(page);
  // The buyer's session ends with this tab, so the other tab is a visitor with a cart of their own.
  await open(page, '/login?as=buyer');
  await page.getByRole('checkbox', { name: /Keep me signed in/ }).uncheck();
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/buyer$/);
  const visitor = await context.newPage();
  const stock = async () => Number((await page.getByText(/[\d,]+ kg left/).first().innerText()).match(/([\d,]+) kg left/)![1].replace(/,/g, ''));

  await open(page, `/marketplace/${BATCH}`);
  const before = await stock();
  await page.getByRole('button', { name: 'Order now' }).click();
  await open(visitor, `/marketplace/${BATCH}`);
  await visitor.getByRole('button', { name: 'Order now' }).click();
  const sheet = visitor.getByRole('dialog');
  await sheet.getByLabel('Name or business').fill('Corner Shop');
  await sheet.getByLabel('Mobile number').fill('01711234567');
  await sheet.getByLabel('E-mail for the invoice').fill('shop@example.com');
  await sheet.getByLabel('Delivery address').fill('12 Lake Road, Gulshan, Dhaka');

  const number = async (tab: Page) => {
    await expect(tab.getByText('Your order number', { exact: true })).toBeVisible({ timeout: 10_000 });
    return (await tab.getByRole('dialog').innerText()).match(/AGRI-ORD-\d{4}-\d+/)![0];
  };
  await Promise.all([page, visitor].map((tab) => tab.getByRole('button', { name: /Hold to place the order/ }).dispatchEvent('click', { detail: 0 })));
  const [a, b] = await Promise.all([number(page), number(visitor)]);
  expect(a).not.toBe(b);
  await open(page, `/marketplace/${BATCH}`);
  expect(await stock()).toBe(before - 100);
});

test('damaged saved data never keeps the site from opening', async ({ page }) => {
  const problems = watch(page);
  await prefs(page);
  await open(page, '/');
  for (const bad of ['[null]', '[{"productId":5}]', '{', '[{"productId":1005,"title":"x","batchNumber":"y","unitPrice":1,"quantity":-5}]']) {
    await page.evaluate((v) => localStorage.setItem('agrihub_cart_v1', v), bad);
    await open(page, '/marketplace');
    await expect(page.getByRole('button', { name: 'Open cart (0)' })).toBeVisible();
  }
  await open(page, '/docs#%E0%A4%A');
  await page.waitForTimeout(300);
  expect(problems()).toEqual([]);
});

test('an ordinary member stays out of the console', async ({ page }) => {
  await prefs(page);
  await as(page, 'buyer');
  await page.goto('/admin/members');
  await expect(page.getByRole('heading', { name: 'This is the operations desk' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await admin(page, '/admin/members');
  await expect(page.getByRole('table')).toBeVisible();
});

test('a browser that blocks storage can still order, and is told when it cannot', async ({ browser }) => {
  const blocked = await browser.newContext();
  await blocked.addInitScript(() => {
    for (const s of ['localStorage', 'sessionStorage']) Object.defineProperty(window, s, { get() { throw new DOMException('no', 'SecurityError'); } });
  });
  const page = await blocked.newPage(), problems = watch(page);
  await open(page, '/login?as=buyer');
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/buyer$/);
  await page.getByRole('banner').getByRole('link', { name: 'Market' }).click();
  await expect(page.locator('main a[href*="/marketplace/BATCH"]').first()).toBeVisible();
  expect(problems()).toEqual([]);
  await blocked.close();

  const bare = await browser.newContext();
  await bare.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get: () => undefined }));
  const other = await bare.newPage();
  await other.goto('/marketplace');
  await expect(other.getByText('The market did not open')).toBeVisible();
  await bare.close();
});

test('the market as a table stays inside a phone screen', async ({ page }) => {
  await prefs(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/marketplace?view=ledger');
  await expect(page.getByRole('table')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});
