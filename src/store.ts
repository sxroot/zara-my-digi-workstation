import type { DemoState } from './types';
import { createInitialState } from './data/fixtures';

const DATA_KEY = 'zmd.demo.data.v1';

function load(): DemoState {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as DemoState;
    const fresh = createInitialState();
    return {
      ...fresh,
      ...parsed,
      settings: { ...fresh.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createInitialState();
  }
}

let state: DemoState = load();

function persist(): void {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(state));
  } catch {
    /* storage may be unavailable; the session still works in memory */
  }
}

export const store = {
  get state(): DemoState {
    return state;
  },
  update(mutator: (draft: DemoState) => void): void {
    mutator(state);
    persist();
  },
  reset(): void {
    state = createInitialState();
    persist();
  },
};
