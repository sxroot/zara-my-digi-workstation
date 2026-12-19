import type { KnowledgeItem, KnowledgeSource, KnowledgeType } from '../types';
import type { ApiResult } from './types';
import { apiResult, findOrThrow } from './http';
import { store } from '../store';

export interface KnowledgeFilters {
  q?: string;
  type?: string;
  projectId?: string;
  source?: string;
  agent?: string;
  topic?: string;
  dateFrom?: string;
  dateTo?: string;
}

export const knowledgeService = {
  async search(filters: KnowledgeFilters = {}): Promise<ApiResult<KnowledgeItem[]>> {
    const query = filters.q?.trim().toLowerCase() ?? '';
    let items = store.state.knowledge.filter((item) => {
      if (filters.type && item.type !== filters.type) return false;
      if (filters.projectId && item.projectId !== filters.projectId) return false;
      if (filters.source && item.source !== filters.source) return false;
      if (filters.agent && item.owner.toLowerCase() !== filters.agent.toLowerCase()) return false;
      if (filters.topic && item.topic !== filters.topic) return false;
      if (filters.dateFrom && item.updatedAt < filters.dateFrom) return false;
      if (filters.dateTo && item.updatedAt > filters.dateTo) return false;
      if (!query) return true;
      return [item.title, item.summary, item.content, item.owner, item.topic, ...item.tags]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
    items = [...items].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return apiResult(items);
  },

  async get(id: string): Promise<ApiResult<KnowledgeItem>> {
    const item = findOrThrow(store.state.knowledge, (entry) => entry.id === id, 'Knowledge item');
    return apiResult(item);
  },

  async sources(): Promise<ApiResult<KnowledgeSource[]>> {
    const sources = Array.from(new Set(store.state.knowledge.map((item) => item.source)));
    return apiResult(sources);
  },

  async types(): Promise<ApiResult<KnowledgeType[]>> {
    const types = Array.from(new Set(store.state.knowledge.map((item) => item.type)));
    return apiResult(types);
  },
};
