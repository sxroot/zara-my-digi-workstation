import { useEffect, useState } from 'react';
import type { DemoRole, Theme } from '../types';
import { DEMO_NOW } from './utils';

const PREFS_KEY = 'zmd.demo.prefs.v1';
const DATA_KEY = 'zmd.demo.data.v1';

export interface DemoPrefs {
  theme: Theme;
  role: DemoRole;
  offline: boolean;
  stale: boolean;
  simulateError: boolean;
}

const DEFAULT_PREFS: DemoPrefs = {
  theme: 'light',
  role: 'founder',
  offline: false,
  stale: false,
  simulateError: false,
};

function readPrefs(): DemoPrefs {
  if (typeof localStorage === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<DemoPrefs>;
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return DEFAULT_PREFS;
  }
}

let prefs: DemoPrefs = readPrefs();
const prefsListeners = new Set<() => void>();

function notifyPrefs(): void {
  prefsListeners.forEach((listener) => listener());
}

function writePrefs(next: DemoPrefs): void {
  prefs = next;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    /* storage may be unavailable; the session still works */
  }
  applyTheme(next.theme);
  notifyPrefs();
}

function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
}

export const demo = {
  get prefs(): DemoPrefs {
    return prefs;
  },
  setTheme(theme: Theme): void {
    writePrefs({ ...prefs, theme });
  },
  toggleTheme(): void {
    writePrefs({ ...prefs, theme: prefs.theme === 'dark' ? 'light' : 'dark' });
  },
  setRole(role: DemoRole): void {
    writePrefs({ ...prefs, role });
  },
  setOffline(offline: boolean): void {
    writePrefs({ ...prefs, offline });
  },
  setStale(stale: boolean): void {
    writePrefs({ ...prefs, stale });
  },
  setSimulateError(simulateError: boolean): void {
    writePrefs({ ...prefs, simulateError });
  },
  reset(): void {
    try {
      localStorage.removeItem(PREFS_KEY);
      localStorage.removeItem(DATA_KEY);
    } catch {
      /* ignore */
    }
    prefs = { ...DEFAULT_PREFS };
    applyTheme('light');
    version.bump();
  },
};

/* ------------------------------------------------------- global version bus
 * Mutations bump the version so every mounted query refetches. The mock store
 * is local-only and is never presented as server storage.
 */

class VersionBus {
  private current = 0;
  private listeners = new Set<() => void>();

  get value(): number {
    return this.current;
  }

  bump(): void {
    this.current += 1;
    this.listeners.forEach((listener) => listener());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const version = new VersionBus();

export function useDemoVersion(): number {
  const [value, setValue] = useState(version.value);
  useEffect(
    () => version.subscribe(() => setValue(version.value)),
    [],
  );
  return value;
}

/**
 * Reactive demo preferences. The command palette, layout, and pages all read
 * through this hook so offline/stale/error/role changes apply immediately.
 */
export function useDemoPrefs(): DemoPrefs {
  const [value, setValue] = useState<DemoPrefs>(prefs);
  useEffect(() => {
    const listener = () => setValue(demo.prefs);
    prefsListeners.add(listener);
    return () => {
      prefsListeners.delete(listener);
    };
  }, []);
  return value;
}

export { DEMO_NOW };
