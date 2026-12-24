// @ts-nocheck: reads files with Node, which the app's own types leave out.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));

test('the security policy allows the inline script in index.html', () => {
  const script = readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const hash = `'sha256-${createHash('sha256').update(script).digest('base64')}'`;
  // Edited index.html? Put this hash in vercel.json.
  expect(JSON.stringify(vercel.headers)).toContain(hash);
});

test('pages open the app; missing files and the api do not', () => {
  const page = new RegExp(`^${vercel.rewrites.at(-1).source}$`);
  for (const path of ['/', '/marketplace/BATCH-2026-VEG-105', '/track/TRK-COLD-2026-8812', '/admin/docs', '/apiary']) expect(page.test(path), path).toBe(true);
  for (const path of ['/api/chat', '/assets/index-old.js', '/photos/none.webp', '/robots.txt', '/config/config.php']) expect(page.test(path), path).toBe(false);
});
