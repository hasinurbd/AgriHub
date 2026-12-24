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

export async function prefs(page: Page, { theme = 'light', lang = 'en' } = {}) {
  await page.addInitScript(
    ([t, l]) => {
      if (sessionStorage.getItem('e2e_prefs')) return;
      sessionStorage.setItem('e2e_prefs', '1');
      localStorage.setItem('agrihub_theme', t);
      localStorage.setItem('agrihub_lang', l);
    },
    [theme, lang]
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
