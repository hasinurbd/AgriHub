import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { open, prefs, sideways, watch } from './helpers';

const PUBLIC = [
  '/', '/marketplace', '/marketplace/BATCH-2026-VEG-105', '/track', '/track/AGRI-ORD-2026-081', '/how-it-works',
  '/network', '/contact', '/docs', '/login', '/register', '/forgot-password', '/farmer', '/buyer', '/logistics',
  '/portal', '/admin/login', '/nothing-here'
];

for (const path of PUBLIC) {
  for (const look of [{ theme: 'light', lang: 'en' }, { theme: 'dark', lang: 'bn' }]) {
    test(`${path} loads cleanly, ${look.theme} ${look.lang}`, async ({ page }) => {
      const problems = watch(page);
      await prefs(page, look);
      await open(page, path);
      await expect(page.locator('html')).toHaveAttribute('lang', look.lang);
      await expect(page).toHaveTitle(/\S/);
      expect(await sideways(page), 'page scrolls sideways').toBeLessThanOrEqual(0);

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForTimeout(700);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
      expect(problems()).toEqual([]);
    });
  }
}

test('every internal link leads to a real page', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await prefs(page);
  const queue = ['/'];
  const seen = new Map<string, string>([['/', 'start']]);
  while (queue.length && seen.size < 90) {
    const path = queue.shift()!;
    await open(page, path);
    await expect(page.getByTestId('not-found'), `${path}, linked from ${seen.get(path)}`).toHaveCount(0);
    const found = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLAnchorElement>('a[href]')]
        .filter((a) => a.origin === location.origin)
        .map((a) => ({ path: a.pathname + a.search, hash: a.hash, here: a.pathname === location.pathname && a.search === location.search }))
    );
    for (const link of found) {
      if (link.here && link.hash.length > 1) {
        expect(await page.locator(`[id="${link.hash.slice(1)}"]`).count(), `${path}${link.hash}`).toBeGreaterThan(0);
      }
      if (!seen.has(link.path) && !/\.\w{2,4}$/.test(link.path)) {
        seen.set(link.path, path);
        queue.push(link.path);
      }
    }
  }
  expect(seen.size).toBeGreaterThan(10);
  expect(problems()).toEqual([]);
});
