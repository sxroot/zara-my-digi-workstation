import type { Settings } from '../types';
import type { ApiResult } from './types';
import { apiResult, commit } from './http';
import { store } from '../store';
import { iso } from '../lib/utils';

export const settingsService = {
  async get(): Promise<ApiResult<Settings>> {
    return apiResult(store.state.settings);
  },

  async update(patch: Partial<Settings>): Promise<ApiResult<Settings>> {
    commit((draft) => {
      const current = draft.settings;
      draft.settings = {
        ...current,
        ...patch,
        profile: { ...current.profile, ...(patch.profile ?? {}) },
        preferences: { ...current.preferences, ...(patch.preferences ?? {}) },
        session: { ...current.session, ...(patch.session ?? {}) },
        backups: { ...current.backups, ...(patch.backups ?? {}) },
        health: { ...current.health, ...(patch.health ?? {}) },
      };
    });
    return apiResult(store.state.settings);
  },

  /** Simulated backup check: updates the local timestamp only. */
  async runBackup(): Promise<ApiResult<Settings>> {
    commit((draft) => {
      draft.settings.backups = {
        ...draft.settings.backups,
        lastBackupAt: iso(0),
        lastBackupStatus: 'success',
      };
    });
    return apiResult(store.state.settings);
  },
};
