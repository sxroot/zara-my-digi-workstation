import type { Briefing } from '../types';
import type { ApiResult } from './types';
import { apiResult } from './http';
import { store } from '../store';
import { DEMO_NOW, iso } from '../lib/utils';

export const briefingService = {
  async get(scope: 'daily' | 'weekly', date: string): Promise<ApiResult<Briefing>> {
    const daily = store.state.briefing;
    if (scope === 'daily') return apiResult({ ...daily, scope: 'daily', date });

    const weekStart = new Date(DEMO_NOW - 7 * 24 * 60 * 60 * 1000).toISOString();
    const recent = store.state.events
      .filter((event) => event.at >= weekStart)
      .slice(0, 6)
      .map((event) => ({
        id: `bf_week_${event.id}`,
        label: event.title,
        detail: event.detail,
        kind: 'agent_activity' as const,
        href: '/command-center',
      }));
    return apiResult({
      ...daily,
      id: 'brief_weekly',
      scope: 'weekly',
      date,
      generatedAt: iso(0),
      facts: [...daily.facts, ...recent],
      recommendations: daily.recommendations,
    });
  },

  async regenerate(): Promise<ApiResult<Briefing>> {
    const updated = { ...store.state.briefing, generatedAt: iso(0) };
    store.update((draft) => {
      draft.briefing = updated;
    });
    return apiResult(updated);
  },
};
