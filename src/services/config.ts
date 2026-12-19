import type { Agent, ImportPreview, Integration, Project, Workflow } from '../types';
import type { ApiResult } from './types';
import { apiResult, commit } from './http';
import { store } from '../store';
import { iso, containsSecretLikeValue } from '../lib/utils';

export interface ConfigPackage {
  schemaVersion: 'zmd.config.v1';
  exportedAt: string;
  app: 'Zara My Digi';
  projects: Project[];
  agents: Agent[];
  workflows: Workflow[];
  integrations: Integration[];
}

export interface ExportResult {
  json: string;
  counts: { projects: number; agents: number; workflows: number; integrations: number };
}

const SECRET_KEY = /api[_-]?key|secret|token|password|passwd|credential/i;

function scanSecrets(value: unknown, path: string, found: string[]): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanSecrets(item, `${path}[${index}]`, found));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const childPath = `${path}.${key}`;
    if (
      SECRET_KEY.test(key) &&
      typeof val === 'string' &&
      val.trim() &&
      !val.startsWith('cred_') &&
      !val.startsWith('{{')
    ) {
      found.push(childPath);
    }
    scanSecrets(val, childPath, found);
  }
}

function buildPackage(): ConfigPackage {
  return {
    schemaVersion: 'zmd.config.v1',
    exportedAt: new Date().toISOString(),
    app: 'Zara My Digi',
    projects: store.state.projects,
    agents: store.state.agents,
    workflows: store.state.workflows,
    integrations: store.state.integrations,
  };
}

export const configService = {
  async exportJson(): Promise<ApiResult<ExportResult>> {
    const package_ = buildPackage();
    const json = JSON.stringify(package_, null, 2);
    return apiResult({
      json,
      counts: {
        projects: package_.projects.length,
        agents: package_.agents.length,
        workflows: package_.workflows.length,
        integrations: package_.integrations.length,
      },
    });
  },

  async previewImport(input: string): Promise<ApiResult<ImportPreview>> {
    const errors: string[] = [];
    const warnings: string[] = [];
    let parsed: Partial<ConfigPackage> | null = null;

    if (!input.trim()) {
      errors.push('Paste a JSON package or choose a file first.');
    } else {
      try {
        parsed = JSON.parse(input) as Partial<ConfigPackage>;
      } catch (error) {
        errors.push(`Invalid JSON: ${error instanceof Error ? error.message : 'parse error'}`);
      }
    }

    let detectedVersion = '';
    let summary: ImportPreview['summary'] = {
      projects: 0,
      agents: 0,
      tasks: 0,
      approvals: 0,
      workflows: 0,
      integrations: 0,
      knowledge: 0,
    };

    if (parsed) {
      detectedVersion = String(parsed.schemaVersion ?? '');
      if (parsed.schemaVersion !== 'zmd.config.v1') {
        errors.push('Unsupported schemaVersion. Expected "zmd.config.v1".');
      }
      if (parsed.app !== 'Zara My Digi') {
        warnings.push('This package was not exported by Zara My Digi.');
      }
      for (const key of ['projects', 'agents', 'workflows', 'integrations'] as const) {
        if (!Array.isArray(parsed[key])) errors.push(`"${key}" must be an array.`);
      }
      if (errors.length === 0) {
        const projects = parsed.projects as Project[];
        const agents = parsed.agents as Agent[];
        const workflows = parsed.workflows as Workflow[];
        const integrations = parsed.integrations as Integration[];
        summary = {
          projects: projects.length,
          agents: agents.length,
          tasks: projects.reduce((total, project) => total + Object.values(project.taskCounts).reduce((a, b) => a + b, 0), 0),
          approvals: 0,
          workflows: workflows.length,
          integrations: integrations.length,
          knowledge: 0,
        };
        if (projects.length === 0) warnings.push('The package contains no projects.');
        if (agents.some((agent) => !agent.id || !agent.name)) errors.push('One or more agents are missing an id or name.');
        if (workflows.some((workflow) => !workflow.id || !workflow.nodes)) errors.push('One or more workflows are missing an id or nodes.');

        const secrets: string[] = [];
        scanSecrets(parsed, '$', secrets);
        if (secrets.length > 0) {
          errors.push(`Secret-like values found and refused: ${secrets.slice(0, 3).join(', ')}${secrets.length > 3 ? '…' : ''}. Secrets are never imported.`);
        }
        if (containsSecretLikeValue(JSON.stringify(parsed)) && secrets.length === 0) {
          warnings.push('The package contains field names that look secret-related; review them before applying.');
        }
      }
    }

    return apiResult({ valid: errors.length === 0, errors, warnings, summary, detectedVersion });
  },

  async applyImport(input: string): Promise<ApiResult<{ applied: boolean; summary: ImportPreview['summary'] }>> {
    const preview = await this.previewImport(input);
    if (!preview.data.valid) throw new Error(preview.data.errors[0] ?? 'Invalid configuration package.');

    let parsed: ConfigPackage;
    try {
      parsed = JSON.parse(input) as ConfigPackage;
    } catch {
      throw new Error('Invalid JSON configuration package.');
    }

    commit((draft) => {
      if (Array.isArray(parsed.projects)) draft.projects = parsed.projects;
      if (Array.isArray(parsed.agents)) draft.agents = parsed.agents;
      if (Array.isArray(parsed.workflows)) draft.workflows = parsed.workflows;
      if (Array.isArray(parsed.integrations)) draft.integrations = parsed.integrations;
    });

    return apiResult({ applied: true, summary: preview.data.summary });
  },

  sampleSchema(): string {
    const sample: ConfigPackage = {
      schemaVersion: 'zmd.config.v1',
      exportedAt: iso(0),
      app: 'Zara My Digi',
      projects: [],
      agents: [],
      workflows: [],
      integrations: [],
    };
    return JSON.stringify(sample, null, 2);
  },
};
