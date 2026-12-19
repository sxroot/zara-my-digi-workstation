/**
 * Store drivers.
 *
 * - `embedded` (default): control-plane state persisted to a JSON file on disk.
 *   Used for local runs and evaluation without a MariaDB server.
 * - `mariadb`: the designed relational schema in migrations/001_init.sql.
 *   State is loaded into an in-memory read model at boot and every mutation is
 *   written through to MariaDB (single-node control plane per Blueprint 3.4).
 *
 * Both drivers expose the same surface: load() -> DemoState, persist(state, touched).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { DemoState } from '../src/types';
import { createInitialState } from '../src/data/fixtures';

export type StoreKind = 'embedded' | 'mariadb';

export interface Store {
  kind: StoreKind;
  /** Load (or lazily seed) the control-plane state. */
  load(): Promise<DemoState>;
  /** Write-through the touched collections. */
  persist(state: DemoState, touched: Set<string>): Promise<void>;
  close(): Promise<void>;
}

const COLLECTIONS = [
  'projects', 'phases', 'tasks', 'dependencies', 'agents', 'assignments',
  'messages', 'rooms', 'handoffs', 'blockers', 'approvals', 'workflows',
  'workflowVersions', 'workflowRuns', 'integrations', 'knowledge', 'events',
  'settings', 'validationRuns', 'evidence', 'briefing',
] as const;

/* ------------------------------------------------------------------ embedded */

export class EmbeddedStore implements Store {
  kind: StoreKind = 'embedded';
  private state: DemoState | null = null;

  constructor(private readonly file: string) {}

  async load(): Promise<DemoState> {
    if (this.state) return this.state;
    try {
      if (fs.existsSync(this.file)) {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8')) as DemoState;
        this.state = { ...createInitialState(), ...parsed };
        return this.state;
      }
    } catch {
      // fall through to a fresh seed if the file is unreadable
    }
    this.state = createInitialState();
    this.persist(this.state, new Set<string>(COLLECTIONS));
    return this.state;
  }

  async persist(state: DemoState, _touched?: Set<string>): Promise<void> {
    this.state = state;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, this.file);
  }

  async close(): Promise<void> {
    if (this.state) await this.persist(this.state);
  }
}

/* ------------------------------------------------------------------- mariadb */

const TABLE_FOR: Record<string, string> = {
  projects: 'projects',
  phases: 'phases',
  tasks: 'tasks',
  dependencies: 'task_dependencies',
  agents: 'agents',
  assignments: 'assignment_drafts',
  messages: 'messages',
  rooms: 'guest_rooms',
  handoffs: 'handoffs',
  blockers: 'blockers',
  approvals: 'approvals',
  workflows: 'workflows',
  workflowVersions: 'workflow_versions',
  workflowRuns: 'workflow_runs',
  integrations: 'integrations',
  knowledge: 'knowledge_items',
  events: 'events',
  validationRuns: 'validation_runs',
  evidence: 'evidence',
  webhookEndpoints: 'webhook_endpoints',
  webhookDeliveries: 'webhook_deliveries',
};

/** Singletons persisted as one-row key/value documents. */
const DOCUMENT_TABLES: Record<string, string> = {
  settings: 'settings',
  briefing: 'briefings',
  // webhookEndpoints/webhookDeliveries are row collections (TABLE_FOR above)
};

interface MariadbConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

export class MariadbStore implements Store {
  kind: StoreKind = 'mariadb';
  private pool: unknown = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private mysql: any = null;
  private state: DemoState | null = null;

  constructor(private readonly config: MariadbConfig, private readonly sqlDir: string) {}

  private async connect(): Promise<void> {
    if (this.pool) return;
    this.mysql = await import('mysql2/promise');
    this.pool = this.mysql.createPool({
      host: this.config.host,
      port: this.config.port,
      user: this.config.user,
      password: this.config.password,
      database: this.config.database,
      connectionLimit: 10,
      namedPlaceholders: true,
    });
  }

  private async query(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
    await this.connect();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [rows] = await (this.pool as any).query(sql, params);
    return rows as Array<Record<string, unknown>>;
  }

  /** Apply pending SQL migrations, tracked in schema_migrations. */
  private async migrate(): Promise<void> {
    await this.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name VARCHAR(128) PRIMARY KEY,
         applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
    const applied = new Set((await this.query('SELECT name FROM schema_migrations')).map((row) => String(row.name)));
    const files = fs.existsSync(this.sqlDir)
      ? fs.readdirSync(this.sqlDir).filter((file) => file.endsWith('.sql')).sort()
      : [];
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(this.sqlDir, file), 'utf8');
      for (const statement of sql.split(/;\s*\n/).map((part) => part.trim()).filter(Boolean)) {
        await this.query(statement);
      }
      await this.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    }
  }

  private async seedIfEmpty(): Promise<void> {
    const rows = await this.query('SELECT COUNT(*) AS total FROM projects');
    if (Number(rows[0].total) > 0) return;
    const seed = createInitialState();
    for (const collection of Object.keys(TABLE_FOR)) {
      await this.persistCollection(collection, seed[collection as keyof DemoState] as unknown[]);
    }
    await this.persistCollection('settings', [seed.settings]);
    await this.persistCollection('briefing', [seed.briefing]);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async persistCollection(collection: string, rows: any[]): Promise<void> {
    const table = TABLE_FOR[collection] ?? DOCUMENT_TABLES[collection];
    if (!table) return;
    for (const row of rows) {
      const payload = JSON.stringify(row);
      if (DOCUMENT_TABLES[collection]) {
        await this.query(
          `INSERT INTO ${table} (doc_key, payload, updated_at) VALUES (?, ?, NOW())
           ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_at = NOW()`,
          [collection, payload],
        );
        continue;
      }
      const id = String(row.id ?? '');
      const projectId = row.projectId ?? null;
      const agentId = row.agentId ?? row.assigneeAgentId ?? row.raisedBy ?? row.fromAgentId ?? null;
      const status = row.status ?? null;
      const createdAt = row.createdAt ?? row.startedAt ?? row.at ?? null;
      const updatedAt = row.updatedAt ?? row.createdAt ?? row.startedAt ?? row.at ?? createdAt;
      await this.query(
        `INSERT INTO ${table} (id, project_id, agent_id, status, payload, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           project_id = VALUES(project_id), agent_id = VALUES(agent_id), status = VALUES(status),
           payload = VALUES(payload), updated_at = NOW()`,
        [id, projectId, agentId, status, payload, createdAt, updatedAt],
      );
    }
  }

  async load(): Promise<DemoState> {
    if (this.state) return this.state;
    await this.connect();
    await this.migrate();
    await this.seedIfEmpty();
    const state = createInitialState();
    // Rehydrate each collection from the database payload columns.
    for (const collection of Object.keys(TABLE_FOR)) {
      const table = TABLE_FOR[collection];
      const rows = await this.query(`SELECT payload FROM ${table}`);
      if (rows.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (state as any)[collection] = rows.map((row) => JSON.parse(String(row.payload)));
      }
    }
    for (const [collection, table] of Object.entries(DOCUMENT_TABLES)) {
      const rows = await this.query('SELECT payload FROM ?? WHERE doc_key = ?', [table, collection]);
      if (rows.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (state as any)[collection] = JSON.parse(String(rows[0].payload));
      }
    }
    this.state = state;
    return state;
  }

  async persist(state: DemoState, touched: Set<string>): Promise<void> {
    this.state = state;
    for (const collection of touched) {
      const value = state[collection as keyof DemoState] as unknown;
      if (Array.isArray(value)) {
        await this.persistCollection(collection, value);
      } else if (DOCUMENT_TABLES[collection]) {
        await this.persistCollection(collection, [value]);
      }
    }
  }

  async close(): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (this.pool as any)?.end?.();
    this.pool = null;
  }
}

export function createStore(env: NodeJS.ProcessEnv): { store: Store; kind: StoreKind } {
  if (env.MARIADB_HOST && env.MARIADB_DATABASE) {
    return {
      kind: 'mariadb',
      store: new MariadbStore(
        {
          host: env.MARIADB_HOST,
          port: Number(env.MARIADB_PORT ?? 3306),
          user: env.MARIADB_USER ?? 'zara',
          password: env.MARIADB_PASSWORD ?? '',
          database: env.MARIADB_DATABASE,
        },
        path.resolve(process.cwd(), 'migrations'),
      ),
    };
  }
  const dataDir = env.ZMD_DATA_DIR ?? path.resolve(process.cwd(), 'server/.data');
  return {
    kind: 'embedded',
    store: new EmbeddedStore(path.join(dataDir, 'state.json')),
  };
}
