/* The circular wipe. A page change or a theme change grows out of the point that was pressed.
   Browsers without view transitions, and people who ask for less motion, get the plain change. */
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { flushSync } from 'react-dom';

type Point = { x: number; y: number };

const preloaders: Record<string, () => Promise<unknown>> = {
  '/marketplace': () => import('../pages/public/MarketplacePage'),
  '/': () => import('../story/StoryPage'),
  '/login': () => import('../pages/public/LoginPage'),
  '/register': () => import('../pages/public/RegisterPage'),
  '/admin/dashboard': () => import('../pages/admin/AdminPanel')
};

export function preload(path: string): Promise<unknown> {
  return (preloaders[path.split(/[?#]/)[0]] ?? (() => Promise.resolve()))().catch(() => undefined);
}

export function pointOf(e: { currentTarget: EventTarget | null; clientX?: number; clientY?: number }): Point {
  // Keyboard presses report 0,0: use the middle of the control instead.
  if (e.clientX || e.clientY) return { x: e.clientX ?? 0, y: e.clientY ?? 0 };
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export async function wipe(from: Point, change: () => void | Promise<void>, duration = 900): Promise<void> {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('startViewTransition' in document)) {
    await change();
    return;
  }
  const vt = (document as any).startViewTransition(change);
  try {
    await vt.ready;
    const R = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y)) + 40;
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${from.x}px ${from.y}px)`, `circle(${R}px at ${from.x}px ${from.y}px)`] },
      { duration, easing: 'cubic-bezier(.7,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
    );
  } catch {
    // The browser skipped the transition; the change itself has still happened.
  }
}

/** Go to a page through the wipe: `const go = useWipeTo(); <a onClick={(e) => go(e, '/marketplace')}>`. */
export function useWipeTo() {
  const navigate = useNavigate();
  return useCallback(
    async (e: React.MouseEvent, to: string) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; // new tab, as usual
      e.preventDefault();
      const from = pointOf(e);
      await preload(to);
      await wipe(from, async () => {
        navigate(to);
        await new Promise((r) => setTimeout(r, 70)); // let the new page paint once
      });
    },
    [navigate]
  );
}

export function wipeTheme(e: { currentTarget: EventTarget | null; clientX?: number; clientY?: number }, toggle: () => void) {
  void wipe(pointOf(e), () => flushSync(toggle), 700);
}
