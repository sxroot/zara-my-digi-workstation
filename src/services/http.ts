import type { DemoState } from '../types';
import { demo, version } from '../lib/demo';
import { store } from '../store';
import type { ApiResult } from './types';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function apiResult<T>(
  data: T,
  options: { stale?: boolean; delayMs?: number } = {},
): Promise<ApiResult<T>> {
  await sleep(options.delayMs ?? 140);
  if (demo.prefs.simulateError) {
    throw new Error('Simulated API failure. Disable simulation or retry.');
  }
  return {
    data,
    meta: {
      stale: demo.prefs.offline || demo.prefs.stale || Boolean(options.stale),
      source: 'mock',
      updatedAt: new Date().toISOString(),
    },
  };
}

/** Mutate the local demo store, persist it, and notify mounted queries. */
export function commit(mutator: (draft: DemoState) => void): void {
  store.update(mutator);
  version.bump();
}

export function findOrThrow<T>(items: T[], predicate: (item: T) => boolean, label: string): T {
  const found = items.find(predicate);
  if (!found) throw new Error(`${label} was not found in the local demo data.`);
  return found;
}

export function notFound(label: string): Error {
  return new Error(`${label} was not found in the local demo data.`);
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}
