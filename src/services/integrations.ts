import type { Integration, IntegrationStatus } from '../types';
import type { ApiResult } from './types';
import { apiResult, commit, findOrThrow, newId } from './http';
import { store } from '../store';
import { iso } from '../lib/utils';

export interface IntegrationFilters {
  category?: string;
  status?: string;
  query?: string;
}

export const integrationService = {
  async list(filters: IntegrationFilters = {}): Promise<ApiResult<Integration[]>> {
    const query = filters.query?.trim().toLowerCase() ?? '';
    let items = store.state.integrations.filter((integration) => {
      if (filters.category && integration.category !== filters.category) return false;
      if (filters.status && integration.status !== filters.status) return false;
      if (!query) return true;
      return [integration.providerLabel, integration.account, integration.requiredAction ?? '']
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
    const rank: Record<IntegrationStatus, number> = {
      needs_attention: 0,
      disconnected: 1,
      unavailable: 2,
      connected: 3,
    };
    items = [...items].sort((a, b) => rank[a.status] - rank[b.status] || a.providerLabel.localeCompare(b.providerLabel));
    return apiResult(items);
  },

  async get(id: string): Promise<ApiResult<Integration>> {
    const integration = findOrThrow(store.state.integrations, (item) => item.id === id, 'Integration');
    return apiResult(integration);
  },

  async connect(id: string, account: string, scopes: string[]): Promise<ApiResult<Integration>> {
    const integration = findOrThrow(store.state.integrations, (item) => item.id === id, 'Integration');
    if (integration.provider === 'n8n') {
      throw new Error('n8n is not running, so a connection cannot be established in this UI-only build.');
    }
    let updated: Integration | undefined;
    commit((draft) => {
      const index = draft.integrations.findIndex((item) => item.id === id);
      if (index === -1) throw new Error('Integration not found.');
      updated = {
        ...draft.integrations[index],
        account: account.trim() || draft.integrations[index].account,
        scopes: scopes.length ? scopes : draft.integrations[index].scopes,
        status: 'connected',
        health: 'healthy',
        lastSyncAt: iso(0),
        requiredAction: undefined,
        lastError: undefined,
        connectedAt: iso(0),
      };
      draft.integrations[index] = updated;
    });
    return apiResult(updated as Integration);
  },

  async disconnect(id: string): Promise<ApiResult<Integration>> {
    let updated: Integration | undefined;
    commit((draft) => {
      const index = draft.integrations.findIndex((item) => item.id === id);
      if (index === -1) throw new Error('Integration not found.');
      updated = {
        ...draft.integrations[index],
        status: 'disconnected',
        health: 'down',
        lastSyncAt: undefined,
        requiredAction: 'Connect to re-establish this integration',
        lastError: undefined,
      };
      draft.integrations[index] = updated;
    });
    return apiResult(updated as Integration);
  },

  async reauthorize(id: string): Promise<ApiResult<Integration>> {
    let updated: Integration | undefined;
    commit((draft) => {
      const index = draft.integrations.findIndex((item) => item.id === id);
      if (index === -1) throw new Error('Integration not found.');
      updated = {
        ...draft.integrations[index],
        status: 'connected',
        health: 'healthy',
        lastSyncAt: iso(0),
        requiredAction: undefined,
        lastError: undefined,
        connectedAt: iso(0),
      };
      draft.integrations[index] = updated;
    });
    return apiResult(updated as Integration);
  },
};
