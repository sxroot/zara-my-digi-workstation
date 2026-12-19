import type { Approval, ApprovalStatus, AuditEntry, RiskLevel } from '../types';
import type { ApiResult } from './types';
import { apiResult, commit, findOrThrow, newId } from './http';
import { store } from '../store';
import { iso } from '../lib/utils';

export interface ApprovalFilters {
  status?: string;
  kind?: string;
  risk?: string;
  query?: string;
}

export type ApprovalDecision = 'approved' | 'rejected' | 'changes_requested' | 'deferred';

export const approvalService = {
  async list(filters: ApprovalFilters = {}): Promise<ApiResult<Approval[]>> {
    const query = filters.query?.trim().toLowerCase() ?? '';
    let items = store.state.approvals.filter((approval) => {
      if (filters.status && approval.status !== filters.status) return false;
      if (filters.kind && approval.kind !== filters.kind) return false;
      if (filters.risk && approval.risk !== filters.risk) return false;
      if (!query) return true;
      return [approval.title, approval.exactAction, approval.requesterName, approval.targetAgentId ?? '']
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
    const rank: Record<ApprovalStatus, number> = {
      pending: 0,
      changes_requested: 1,
      approved: 2,
      rejected: 3,
      expired: 4,
      cancelled: 5,
    };
    items = [...items].sort((a, b) => rank[a.status] - rank[b.status] || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return apiResult(items);
  },

  async get(id: string): Promise<ApiResult<Approval>> {
    const approval = findOrThrow(store.state.approvals, (item) => item.id === id, 'Approval');
    return apiResult(approval);
  },

  async decide(
    id: string,
    decision: ApprovalDecision,
    note?: string,
  ): Promise<ApiResult<Approval>> {
    let updated: Approval | undefined;
    commit((draft) => {
      const index = draft.approvals.findIndex((approval) => approval.id === id);
      if (index === -1) throw new Error('Approval not found.');
      const current = draft.approvals[index];
      if (current.status !== 'pending') {
        throw new Error('Only pending approvals can be decided.');
      }
      const entry: AuditEntry = {
        id: newId('aud'),
        at: iso(0),
        actor: 'Founder',
        action: `approval.${decision}`,
        detail: note?.trim() || `Decision recorded: ${decision}.`,
      };
      updated = {
        ...current,
        status: decision === 'deferred' ? 'pending' : (decision as ApprovalStatus),
        decidedAt: iso(0),
        decidedBy: 'Founder',
        decisionNote: note?.trim() || current.decisionNote,
        audit: [...current.audit, entry],
      };
      draft.approvals[index] = updated;
    });
    return apiResult(updated as Approval);
  },
};
