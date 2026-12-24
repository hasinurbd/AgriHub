import { describe, expect, it } from 'vitest';
import { safeNext } from './validate';

const next = (raw: string | null) => safeNext(raw, 'https://agrihub.example');

describe('where a sign-in may go next', () => {
  it('keeps paths of this site', () => {
    expect(next('/farmer?tab=lots#top')).toBe('/farmer?tab=lots#top');
    expect(next('/marketplace/BATCH-1')).toBe('/marketplace/BATCH-1');
  });
  it('drops anything that leads elsewhere', () => {
    for (const raw of ['/.//example.com/x', '/x/..//example.com', '/%2e//example.com', '//example.com', '/\\example.com', '/\t/example.com', 'https://example.com', 'javascript:alert(1)', '', null]) expect(next(raw)).toBeNull();
  });
  it('does not return to the sign-in pages', () => {
    expect(next('/login?next=/farmer')).toBeNull();
    expect(next('/./register')).toBeNull();
  });
});
