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
});

test('nobody gets into the console with a sample login, and nothing public links to it', async ({ page }) => {
  await prefs(page);
  // Somebody who was signed in as the old sample administrator is signed out.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('old_admin')) return;
    sessionStorage.setItem('old_admin', '1');
    localStorage.setItem('agrihub_active_session_v1', JSON.stringify({ id: 1, role: 'admin', full_name: 'System Administrator', email: 'admin@agrihub.local', is_demo: true }));
    localStorage.setItem('agrihub_demo_users', JSON.stringify([{ id: 1, role: 'admin', full_name: 'System Administrator', email: 'admin@agrihub.local', passwords: ['Password123!'] }]));
  });
  await page.goto('/admin/dashboard');
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole('button', { name: /sample/i })).toHaveCount(0);
  for (const where of ['/admin/login', '/login']) {
    for (const email of ['admin@agrihub.local', 'admin@agrihub.com']) {
      await open(page, where);
      const form = page.locator('form').filter({ has: page.locator('input[type="password"]') });
      await form.locator('input[type="email"]').fill(email);
      await form.locator('input[type="password"]').fill('Password123!');
      await form.locator('button[type="submit"]').click();
      await expect(form.getByRole('alert').first()).toBeVisible();
      await expect(page).toHaveURL(new RegExp(where));
    }
  }
  for (const path of ['/', '/login', '/docs', '/how-it-works', '/contact', '/credits']) {
    await open(page, path);
    await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);
  }
});

/** Clicks the button for a chapter and waits for the page to get there. */
const chapter = async (page: Page, name: string) => {
  const step = page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name });
  await step.click();
  await expect(step).toHaveAttribute('aria-current', 'step');
};

test('the demo can be played by hand', async ({ page }) => {
  test.setTimeout(60_000);
  const problems = watch(page);
  await prefs(page);
  await open(page, '/demo');
  await expect(page).toHaveURL(/\/$/);
  const now = page.locator('[data-words]:not([inert])'); // only the chapter on screen
  const next = now.getByRole('button', { name: 'Next', exact: true });
  await chapter(page, 'Farmer');
  await now.getByLabel('Price per kilo').fill('60');
  await next.click();
  await now.getByLabel('How much?').fill('240');
  await expect(now.getByText('BDT 15,570')).toBeVisible(); // 14,400 + 450 delivery + 720 VAT
  await next.click();
  await expect(now.getByRole('button', { name: 'Start the truck' })).toBeVisible();
  await page.waitForTimeout(1300); // the page is still gliding to the road
  await now.getByRole('button', { name: 'Start the truck' }).click();
  await now.getByRole('button', { name: 'Leave the door open' }).click();
  await expect(now.getByText(/Too warm!/)).toBeVisible();
  await now.getByRole('button', { name: 'Close the door' }).click();
  await expect(now.getByText('Arrived in Dhaka.')).toBeVisible({ timeout: 15_000 });
  await next.click();
  await hold(page, /Hold to hand over/);
  await expect(now.getByText('Delivered. The farmer has been paid.')).toBeVisible();
  await next.click();
  await expect(now.getByText('The load got warm, and it was written down')).toBeVisible();
  await expect(now.getByText('Farmer received BDT 14,400')).toBeVisible();
  expect(problems()).toEqual([]);
});

test('the demo plays by itself, and gives way as soon as the visitor scrolls', async ({ page }) => {
  test.setTimeout(75_000);
  await prefs(page);
  await open(page, '/');
  const now = page.locator('[aria-current="step"]');
  await page.getByRole('button', { name: 'Play it for me' }).click();
  await expect(now).toHaveText('Farmer');
  await page.mouse.wheel(0, 40);
  await expect(page.getByRole('button', { name: 'Pause and take over' })).toBeHidden();
  await page.getByRole('link', { name: 'Demo', exact: true }).first().click();
  await expect(now).toHaveText('Start');
  await page.getByRole('button', { name: 'Play it for me' }).click();
  await expect(now).toHaveText('Done', { timeout: 50_000 });
  await expect(page.getByText('Farmer received BDT 10,400')).toBeVisible(); // 200 kg at 52
});

test('the truck can be dragged along the map, and a district opens its lots', async ({ page }) => {
  await prefs(page);
  await open(page, '/');
  await chapter(page, 'Truck');
  await page.waitForTimeout(1500); // the map settles
  const road = page.getByLabel('Where the truck is'), before = Number(await road.inputValue());
  const at = (await page.locator('[data-truck]').boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + 90, at.y + 200, { steps: 8 });
  await page.mouse.up();
  expect(Number(await road.inputValue())).toBeGreaterThan(before + 20);

  await chapter(page, 'Start');
  await page.getByRole('button', { name: /^Sylhet: \d+ on sale/ }).click();
  await page.getByRole('link', { name: /See .*lot/ }).click();
  await expect(page).toHaveURL(/district=Sylhet/);
});

test('the country can be turned in 3D, and the story plays on it', async ({ page }) => {
  test.setTimeout(120_000); // the test machine draws 3D without a graphics card, next to three other tests
  const problems = watch(page);
  await prefs(page, { view: '3d' });
  await open(page, '/');
  const sylhet = page.getByRole('button', { name: /^Sylhet: \d+ on sale/ });
  await expect(sylhet).toBeVisible({ timeout: 40_000 });
  await page.waitForTimeout(800);
  const before = (await sylhet.boundingBox())!;
  await page.mouse.move(1050, 640);
  await page.mouse.down();
  await page.mouse.move(850, 640, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await sylhet.boundingBox())!.x - before.x), { timeout: 20_000 }).toBeGreaterThan(60);

  await chapter(page, 'Buyer');
  await page.getByLabel('How much?').fill('400');
  await chapter(page, 'Truck');
  await page.getByRole('button', { name: 'Leave the door open' }).click();
  await expect(page.getByText(/Too warm!/)).toBeVisible({ timeout: 15_000 });
  await chapter(page, 'Done');
  await page.getByRole('button', { name: 'Flat map' }).click();
  await expect(page.getByRole('button', { name: '3D map' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '3D map' })).toBeAttached(); // the choice is kept
  expect(problems()).toEqual([]);
});

test('everything below the demo can be tried', async ({ page }) => {
  const problems = watch(page);
  await prefs(page);
  await open(page, '/');
  const pass = page.getByRole('button', { name: 'Pass it on' });
  for (let i = 0; i < 5; i++) await pass.click();
  await expect(page.getByText('Five hands the usual way, two with AgriHub.')).toBeVisible();

  await page.getByRole('button', { name: 'Previous desk' }).click();
  await expect(page.getByRole('heading', { name: 'Administrator' })).toBeVisible();
  await page.getByRole('button', { name: 'Next desk' }).click();
  await expect(page.getByRole('heading', { name: 'Farmer', exact: true }).last()).toBeVisible();

  await page.getByRole('button', { name: 'Cut the signal' }).click();
  await page.getByRole('button', { name: 'Write an entry' }).click();
  await expect(page.getByText('1 entry waiting on this device.')).toBeVisible();
  await page.getByRole('button', { name: 'Bring it back' }).click();
  await expect(page.getByText('Signal is back. 1 entry sent.')).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 20_000 }), page.getByRole('button', { name: 'Download a sample' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^AgriHub-Invoice-.*\.pdf$/);
  await page.getByRole('button', { name: 'Make it night' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'বাংলায় দেখুন' }).click();
  await expect(page.getByRole('heading', { name: 'নিজে চালিয়ে দেখুন' })).toBeVisible();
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
  // The very same millisecond: both tabs come up with the same number and the same id.
  const instant = Date.now();
  for (const tab of [page, visitor]) await tab.evaluate((t) => { Date.now = () => t; }, instant);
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
