-- Zara My Digi — control-plane schema (MariaDB 10.6+/InnoDB, utf8mb4)
--
-- Design notes
-- ------------
-- * Every domain table keeps an `id` VARCHAR(64) primary key matching the
--   client-facing identifiers (prj_*, agt_*, t_*, appr_*, wf_*, run_*, msg_*…)
--   so the API contract and the UI stay stable across the mock→live switch.
-- * Columns that the API filters or sorts on (project_id, agent_id, status,
--   created_at, updated_at) are materialized real columns with indexes; the
--   full client-facing model for each row is stored in `payload` JSON so the
--   API can return view models without a join per field. Normalized columns
--   stay authoritative for identity/relationships; `payload` is the view model.
-- * Ownership boundaries: project_id on tasks/messages/blockers/approvals/
--   assignments enforces project scoping; agents can only touch rows whose
--   project matches their membership (enforced in the service layer).

CREATE TABLE IF NOT EXISTS users (
  id             VARCHAR(64)  NOT NULL,
  email          VARCHAR(190) NOT NULL,
  name           VARCHAR(120) NOT NULL,
  role           ENUM('founder','viewer') NOT NULL DEFAULT 'viewer',
  password_hash  CHAR(128)    NOT NULL,
  password_salt  CHAR(32)     NOT NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS projects (
  id            VARCHAR(64)  NOT NULL,
  name          VARCHAR(160) NOT NULL,
  slug          VARCHAR(160) NOT NULL,
  summary       TEXT         NULL,
  status        ENUM('on_track','at_risk','blocked','paused','complete') NOT NULL DEFAULT 'on_track',
  health        ENUM('good','watch','critical') NOT NULL DEFAULT 'good',
  owner         VARCHAR(120) NULL,
  cadence       ENUM('daily','weekly','on_demand') NOT NULL DEFAULT 'daily',
  phase_progress TINYINT UNSIGNED NOT NULL DEFAULT 0,
  connectors    JSON         NULL,  -- read-model aggregate of project connectors
  tags          JSON         NULL,
  payload       JSON         NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_projects_slug (slug),
  KEY idx_projects_status (status),
  KEY idx_projects_health (health)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS phases (
  id          VARCHAR(64) NOT NULL,
  project_id  VARCHAR(64) NOT NULL,
  name        VARCHAR(160) NOT NULL,
  status      ENUM('planned','active','complete','at_risk') NOT NULL DEFAULT 'planned',
  payload     JSON NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_phases_project (project_id),
  CONSTRAINT fk_phases_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tasks (
  id                VARCHAR(64) NOT NULL,
  project_id        VARCHAR(64) NOT NULL,
  title             VARCHAR(200) NOT NULL,
  status            ENUM('backlog','ready','in_progress','in_review','blocked','done') NOT NULL DEFAULT 'ready',
  priority          ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  assignee_agent_id VARCHAR(64) NULL,
  phase_id          VARCHAR(64) NULL,
  payload           JSON NOT NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tasks_project (project_id),
  KEY idx_tasks_status (status),
  KEY idx_tasks_assignee (assignee_agent_id),
  CONSTRAINT fk_tasks_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS task_dependencies (
  id          VARCHAR(64) NOT NULL,
  project_id  VARCHAR(64) NOT NULL,
  from_task_id VARCHAR(64) NOT NULL,
  to_task_id  VARCHAR(64) NOT NULL,
  status      ENUM('satisfied','blocked','open') NOT NULL DEFAULT 'open',
  payload     JSON NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_deps_project (project_id),
  KEY idx_deps_from (from_task_id),
  KEY idx_deps_to (to_task_id),
  CONSTRAINT fk_deps_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  CONSTRAINT fk_deps_from FOREIGN KEY (from_task_id) REFERENCES tasks (id) ON DELETE CASCADE,
  CONSTRAINT fk_deps_to FOREIGN KEY (to_task_id) REFERENCES tasks (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS agents (
  id                VARCHAR(64) NOT NULL,
  name              VARCHAR(120) NOT NULL,
  handle            VARCHAR(120) NOT NULL,
  role              ENUM('developer','reviewer','manager','content','automation') NOT NULL,
  host              VARCHAR(80)  NOT NULL,
  status            ENUM('ACTIVE','IDLE','BLOCKED','WAITING','OFFLINE','UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
  heartbeat_at      TIMESTAMP    NULL,
  payload           JSON NOT NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_agents_handle (handle),
  KEY idx_agents_status (status),
  KEY idx_agents_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS agent_memberships (
  agent_id     VARCHAR(64) NOT NULL,
  project_id   VARCHAR(64) NOT NULL,
  role         VARCHAR(40) NOT NULL,
  scope        VARCHAR(120) NOT NULL,
  can_write    TINYINT(1)  NOT NULL DEFAULT 0,
  payload      JSON NOT NULL,
  PRIMARY KEY (agent_id, project_id),
  KEY idx_memberships_project (project_id),
  CONSTRAINT fk_memberships_agent FOREIGN KEY (agent_id) REFERENCES agents (id) ON DELETE CASCADE,
  CONSTRAINT fk_memberships_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assignment_drafts (
  id          VARCHAR(64) NOT NULL,
  project_id  VARCHAR(64) NOT NULL,
  agent_id    VARCHAR(64) NOT NULL,
  task_id     VARCHAR(64) NOT NULL,
  title       VARCHAR(200) NOT NULL,
  status      ENUM('draft','proposed','review','approved_local','rejected_local') NOT NULL DEFAULT 'proposed',
  created_by  VARCHAR(120) NULL,
  payload     JSON NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_assignments_project (project_id),
  KEY idx_assignments_agent (agent_id),
  CONSTRAINT fk_assignments_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  CONSTRAINT fk_assignments_agent FOREIGN KEY (agent_id) REFERENCES agents (id) ON DELETE RESTRICT,
  CONSTRAINT fk_assignments_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS guest_rooms (
  id          VARCHAR(64) NOT NULL,
  project_id  VARCHAR(64) NOT NULL,
  name        VARCHAR(160) NOT NULL,
  payload     JSON NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_rooms_project (project_id),
  CONSTRAINT fk_rooms_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS room_participants (
  room_id    VARCHAR(64) NOT NULL,
  agent_id   VARCHAR(64) NOT NULL,
  PRIMARY KEY (room_id, agent_id),
  CONSTRAINT fk_participants_room FOREIGN KEY (room_id) REFERENCES guest_rooms (id) ON DELETE CASCADE,
  CONSTRAINT fk_participants_agent FOREIGN KEY (agent_id) REFERENCES agents (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS messages (
  id             VARCHAR(64) NOT NULL,
  room_id        VARCHAR(64) NOT NULL,
  sender_id      VARCHAR(64) NOT NULL,
  recipient_id   VARCHAR(64) NOT NULL,
  project_id     VARCHAR(64) NULL,
  task_id        VARCHAR(64) NULL,
  category       ENUM('message','handoff','blocker','notification','guest_room') NOT NULL DEFAULT 'message',
  subject        VARCHAR(200) NOT NULL,
  read           TINYINT(1) NOT NULL DEFAULT 0,
  acknowledged   TINYINT(1) NOT NULL DEFAULT 0,
  is_assignment  TINYINT(1) NOT NULL DEFAULT 0,
  payload        JSON NOT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_messages_room (room_id),
  KEY idx_messages_project (project_id),
  KEY idx_messages_recipient (recipient_id),
  KEY idx_messages_created (created_at),
  CONSTRAINT fk_messages_room FOREIGN KEY (room_id) REFERENCES guest_rooms (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS handoffs (
  id           VARCHAR(64) NOT NULL,
  project_id   VARCHAR(64) NOT NULL,
  from_agent_id VARCHAR(64) NOT NULL,
  to_agent_id  VARCHAR(64) NOT NULL,
  task_id      VARCHAR(64) NOT NULL,
  status       ENUM('open','accepted','closed') NOT NULL DEFAULT 'open',
  payload      JSON NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_handoffs_project (project_id),
  CONSTRAINT fk_handoffs_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS blockers (
  id          VARCHAR(64) NOT NULL,
  project_id  VARCHAR(64) NOT NULL,
  title       VARCHAR(200) NOT NULL,
  severity    ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  status      ENUM('open','resolved') NOT NULL DEFAULT 'open',
  raised_by   VARCHAR(64) NULL,
  task_id     VARCHAR(64) NULL,
  payload     JSON NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_blockers_project (project_id),
  KEY idx_blockers_status (status),
  CONSTRAINT fk_blockers_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS approvals (
  id             VARCHAR(64) NOT NULL,
  kind           ENUM('assignment','scope_change','integration_action','sensitive_operation','workflow_publish','data_import') NOT NULL,
  title          VARCHAR(200) NOT NULL,
  status         ENUM('pending','approved','rejected','changes_requested','expired','cancelled') NOT NULL DEFAULT 'pending',
  risk           ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  requester_id   VARCHAR(64) NULL,
  project_id     VARCHAR(64) NULL,
  target_agent_id VARCHAR(64) NULL,
  decided_by     VARCHAR(120) NULL,
  decided_at     TIMESTAMP NULL,
  expires_at     TIMESTAMP NULL,
  payload        JSON NOT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_approvals_status (status),
  KEY idx_approvals_project (project_id),
  KEY idx_approvals_risk (risk)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS approval_evidence (
  id          VARCHAR(64) NOT NULL,
  approval_id VARCHAR(64) NOT NULL,
  label       VARCHAR(160) NOT NULL,
  payload     JSON NOT NULL,
  PRIMARY KEY (id),
  KEY idx_evidence_approval (approval_id),
  CONSTRAINT fk_evidence_approval FOREIGN KEY (approval_id) REFERENCES approvals (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS approval_audit (
  id          VARCHAR(64) NOT NULL,
  approval_id VARCHAR(64) NOT NULL,
  actor       VARCHAR(120) NOT NULL,
  action      VARCHAR(80) NOT NULL,
  at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  payload     JSON NOT NULL,
  PRIMARY KEY (id),
  KEY idx_audit_approval (approval_id),
  CONSTRAINT fk_audit_approval FOREIGN KEY (approval_id) REFERENCES approvals (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workflows (
  id           VARCHAR(64) NOT NULL,
  name         VARCHAR(160) NOT NULL,
  status       ENUM('draft','published','disabled') NOT NULL DEFAULT 'draft',
  trigger_type ENUM('webhook','schedule','manual') NOT NULL DEFAULT 'manual',
  version      INT UNSIGNED NOT NULL DEFAULT 1,
  run_count    INT UNSIGNED NOT NULL DEFAULT 0,
  credential_ref VARCHAR(120) NULL,
  payload      JSON NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_workflows_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workflow_versions (
  id          VARCHAR(64) NOT NULL,
  workflow_id VARCHAR(64) NOT NULL,
  version     INT UNSIGNED NOT NULL,
  author      VARCHAR(120) NULL,
  payload     JSON NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_versions_workflow (workflow_id),
  CONSTRAINT fk_versions_workflow FOREIGN KEY (workflow_id) REFERENCES workflows (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workflow_runs (
  id             VARCHAR(64) NOT NULL,
  workflow_id    VARCHAR(64) NOT NULL,
  status         ENUM('success','failed','running','skipped') NOT NULL DEFAULT 'success',
  correlation_id VARCHAR(80) NULL,
  started_at     TIMESTAMP NULL,
  finished_at    TIMESTAMP NULL,
  payload        JSON NOT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_runs_workflow (workflow_id),
  KEY idx_runs_status (status),
  CONSTRAINT fk_runs_workflow FOREIGN KEY (workflow_id) REFERENCES workflows (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS integrations (
  id            VARCHAR(64) NOT NULL,
  provider      VARCHAR(80) NOT NULL,
  provider_label VARCHAR(120) NOT NULL,
  category      ENUM('source_control','storage','spreadsheet','automation','hosting','social') NOT NULL,
  status        ENUM('connected','needs_attention','disconnected','unavailable') NOT NULL DEFAULT 'disconnected',
  health        ENUM('healthy','degraded','down','not_run') NOT NULL DEFAULT 'down',
  account       VARCHAR(190) NULL,
  last_sync_at  TIMESTAMP NULL,
  payload       JSON NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_integrations_provider (provider),
  KEY idx_integrations_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS knowledge_items (
  id          VARCHAR(64) NOT NULL,
  title       VARCHAR(200) NOT NULL,
  type        ENUM('document','note','decision','resource','evidence') NOT NULL,
  project_id  VARCHAR(64) NULL,
  source      ENUM('github','drive','sheets','n8n','manual','agent') NOT NULL DEFAULT 'manual',
  owner       VARCHAR(120) NULL,
  topic       VARCHAR(80) NULL,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  payload     JSON NOT NULL,
  PRIMARY KEY (id),
  KEY idx_knowledge_project (project_id),
  KEY idx_knowledge_type (type),
  CONSTRAINT fk_knowledge_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evidence (
  id          VARCHAR(64) NOT NULL,
  project_id  VARCHAR(64) NOT NULL,
  kind        ENUM('validation','commit','document','test','manual') NOT NULL DEFAULT 'manual',
  payload     JSON NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_evidence_project (project_id),
  CONSTRAINT fk_evidence_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS validation_runs (
  id          VARCHAR(64) NOT NULL,
  project_id  VARCHAR(64) NOT NULL,
  task_id     VARCHAR(64) NULL,
  agent_id    VARCHAR(64) NULL,
  type        ENUM('build','test','lint','deploy','security') NOT NULL DEFAULT 'test',
  status      ENUM('passed','failed','running','skipped') NOT NULL DEFAULT 'running',
  started_at  TIMESTAMP NULL,
  payload     JSON NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_runs2_project (project_id),
  KEY idx_runs2_status (status),
  CONSTRAINT fk_runs2_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS events (
  id          VARCHAR(64) NOT NULL,
  category    ENUM('project','agent','approval','workflow','integration','system') NOT NULL,
  severity    ENUM('info','warning','critical') NOT NULL DEFAULT 'info',
  title       VARCHAR(200) NOT NULL,
  actor       VARCHAR(120) NULL,
  project_id  VARCHAR(64) NULL,
  agent_id    VARCHAR(64) NULL,
  workflow_id VARCHAR(64) NULL,
  at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  payload     JSON NOT NULL,
  PRIMARY KEY (id),
  KEY idx_events_at (at),
  KEY idx_events_category (category),
  KEY idx_events_project (project_id),
  KEY idx_events_agent (agent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS webhook_endpoints (
  id          VARCHAR(64) NOT NULL,
  name        VARCHAR(160) NOT NULL,
  direction   ENUM('inbound','outbound') NOT NULL,
  method      ENUM('GET','POST','PUT','PATCH','DELETE') NOT NULL DEFAULT 'POST',
  path        VARCHAR(120) NULL,
  url         VARCHAR(400) NULL,
  enabled     TINYINT(1) NOT NULL DEFAULT 1,
  payload     JSON NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_webhooks_direction (direction)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id             VARCHAR(64) NOT NULL,
  webhook_id     VARCHAR(64) NOT NULL,
  attempt        INT UNSIGNED NOT NULL DEFAULT 1,
  ok             TINYINT(1) NOT NULL DEFAULT 0,
  http_status    INT NULL,
  duration_ms    INT UNSIGNED NULL,
  idempotency_key VARCHAR(120) NULL,
  event_id       VARCHAR(64) NULL,
  payload        JSON NOT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_deliveries_webhook (webhook_id),
  KEY idx_deliveries_created (created_at),
  CONSTRAINT fk_deliveries_webhook FOREIGN KEY (webhook_id) REFERENCES webhook_endpoints (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Single-row key/value documents for the settings and briefing aggregates.
CREATE TABLE IF NOT EXISTS settings (
  doc_key     VARCHAR(64) NOT NULL,
  payload     JSON NOT NULL,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (doc_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS briefings (
  doc_key     VARCHAR(64) NOT NULL,
  payload     JSON NOT NULL,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (doc_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
