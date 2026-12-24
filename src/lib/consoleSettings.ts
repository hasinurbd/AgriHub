/* The two operating limits an administrator can set. Every screen that judges a reading or a
   stock level reads them from here. */
import { useSyncExternalStore } from 'react';

export interface ConsoleSettings {
  /** Degrees above its target at which a load on the road counts as warm. */
  warmMargin: number;
  /** A lot with this much left, or less, counts as low. */
  lowStock: number;
}

const KEY = 'agrihub_console_settings_v1';
const CHANGED = 'agrihub:settings';
export const DEFAULT_SETTINGS: ConsoleSettings = { warmMargin: 2, lowStock: 200 };

let cached: ConsoleSettings | null = null;

export function readSettings(): ConsoleSettings {
  if (cached) return cached;
  let saved: Partial<ConsoleSettings> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    // Unreadable or blocked storage: the defaults apply.
  }
  cached = {
    warmMargin: typeof saved.warmMargin === 'number' ? saved.warmMargin : DEFAULT_SETTINGS.warmMargin,
    lowStock: typeof saved.lowStock === 'number' ? saved.lowStock : DEFAULT_SETTINGS.lowStock
  };
  return cached;
}

export function saveSettings(next: ConsoleSettings): void {
  cached = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing: the change lasts for this visit.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cached = null;
    onChange();
  };
  window.addEventListener(CHANGED, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function useConsoleSettings(): ConsoleSettings {
  return useSyncExternalStore(subscribe, readSettings);
}
