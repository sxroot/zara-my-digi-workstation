import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  SlidersHorizontal,
  ShieldCheck,
  HeartPulse,
  Database,
  Download,
  Upload,
  Copy,
  RotateCcw,
  LogOut,
  CheckCheck,
  AlertTriangle,
} from 'lucide-react';
import { PageHeader, Kbd } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { LoadingState, ErrorState, Banner, PermissionDenied } from '../components/ui/feedback';
import { ConfirmDialog } from '../components/ui/overlays';
import { Field, Input, Select, Checkbox, Textarea } from '../components/ui/form';
import { Tabs } from '../components/ui/tabs';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { apiMode, sessionUser } from '../services/remote';
import { Plug } from 'lucide-react';
import { demo, useDemoPrefs } from '../lib/demo';
import { store } from '../store';
import { download, fullDate, safeJsonParse, containsSecretLikeValue } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import type { ImportPreview } from '../types';

const timezones = [
  'Europe/London',
  'Europe/Berlin',
  'Europe/Istanbul',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
];

export function Settings() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const prefs = useDemoPrefs();
  const [tab, setTab] = useState('profile');
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmApply, setConfirmApply] = useState(false);
  const [importText, setImportText] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [engineStatus, setEngineStatus] = useState<{ configured: boolean; baseUrl: string | null; running: boolean; workflowEngine: string; note: string } | null>(null);
  const [engineTest, setEngineTest] = useState<{ checked: boolean; httpStatus: number | null; durationMs: number; healthy: boolean; error?: string } | null>(null);


  const fileRef = useRef<HTMLInputElement>(null);

  const settingsQuery = useDemoQuery(() => api.settings.get(), []);
  const settings = settingsQuery.data;

  useEffect(() => {
    if (apiMode() !== 'remote' || engineStatus) return;
    api.engine.status()
      .then((result) => setEngineStatus(result.data))
      .catch(() => setEngineStatus({ configured: false, baseUrl: null, running: false, workflowEngine: 'not_running', note: 'Control plane unreachable.' }));
  }, [engineStatus, settingsQuery.data]);

  if (settingsQuery.loading || !settings) return <LoadingState label="Loading settings" rows={4} />;
  if (settingsQuery.error) {
    return <ErrorState title="Settings could not load" description={settingsQuery.error} onRetry={settingsQuery.refresh} onReset={() => window.location.reload()} />;
  }

  const saveProfile = async () => {
    setBusy('profile');
    try {
      await api.settings.update({ profile: settings.profile });
      toast({ title: 'Profile saved locally', description: 'Preferences live in this browser only; no server account exists.', variant: 'success' });
    } catch (caught) {
      toast({ title: 'Save failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const savePreferences = async (patch: Partial<typeof settings.preferences>) => {
    try {
      await api.settings.update({ preferences: { ...settings.preferences, ...patch } });
    } catch (caught) {
      toast({ title: 'Preference not saved', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const runBackup = async () => {
    setBusy('backup');
    try {
      await api.settings.runBackup();
      toast({ title: 'Backup check simulated', description: 'The local backup timestamp was refreshed. No data left this browser.', variant: 'success' });
      settingsQuery.refresh();
    } catch (caught) {
      toast({ title: 'Backup check failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const exportConfig = async () => {
    setBusy('export');
    try {
      const result = await api.config.exportJson();
      download(`zmd-config-${new Date().toISOString().slice(0, 10)}.json`, result.data.json);
      toast({
        title: 'Configuration exported (simulated)',
        description: `${result.data.counts.projects} projects, ${result.data.counts.agents} agents, ${result.data.counts.workflows} workflows, ${result.data.counts.integrations} integrations.`,
        variant: 'success',
      });
    } catch (caught) {
      toast({ title: 'Export failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const validateImport = async () => {
    setBusy('validate');
    try {
      const result = await api.config.previewImport(importText);
      setPreview(result.data);
      toast({
        title: result.data.valid ? 'Package looks valid' : 'Package has problems',
        description: result.data.valid ? 'Review the preview before applying.' : result.data.errors[0],
        variant: result.data.valid ? 'success' : 'warning',
      });
    } catch (caught) {
      toast({ title: 'Validation failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const applyImport = async () => {
    setBusy('apply');
    try {
      const result = await api.config.applyImport(importText);
      toast({
        title: 'Configuration applied (simulated)',
        description: `${result.data.summary.projects} projects, ${result.data.summary.agents} agents, ${result.data.summary.workflows} workflows imported locally.`,
        variant: 'success',
      });
      setConfirmApply(false);
      setPreview(null);
      setImportText('');
      settingsQuery.refresh();
      store.reset();
      toast({ title: 'Demo store refreshed', description: 'Reloaded the imported configuration into the UI.', variant: 'info' });
      window.location.reload();
    } catch (caught) {
      toast({ title: 'Import refused', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
      setConfirmApply(false);
    } finally {
      setBusy(null);
    }
  };

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setImportText(String(reader.result ?? ''));
      setPreview(null);
    };
    reader.readAsText(file);
  };

  const copySample = async () => {
    const sample = api.config.sampleSchema();
    void navigator.clipboard
      ?.writeText(sample)
      .then(() => toast({ title: 'Sample schema copied', description: 'Use it as a starting point for a package.', variant: 'success' }))
      .catch(() => toast({ title: 'Clipboard unavailable', description: 'Select the sample text manually.', variant: 'warning' }));
  };

  const localGuard = containsSecretLikeValue(importText);

  return (
    <div>
      <PageHeader
        eyebrow="Reference · System"
        title="Settings"
        description="Demo profile, preferences, theme, notifications, session overview, system health, backup status, and JSON configuration import/export."
      />

      <Banner variant="warning" title="Real authentication, secrets, backups, and deployment are out of scope" className="mb-4">
        This is a UI-only build. Nothing here signs in, stores credentials, runs a real backup, or deploys anything.
        Values persist in this browser’s local demo storage only.
      </Banner>

      <Tabs
        value={tab}
        onChange={setTab}
        ariaLabel="Settings sections"
        items={[
          { value: 'profile', label: 'Profile', icon: <User className="h-3.5 w-3.5" aria-hidden /> },
          { value: 'preferences', label: 'Preferences', icon: <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden /> },
          { value: 'security', label: 'Session & security', icon: <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> },
          { value: 'health', label: 'Health & backups', icon: <HeartPulse className="h-3.5 w-3.5" aria-hidden /> },
          { value: 'data', label: 'Data & JSON', icon: <Database className="h-3.5 w-3.5" aria-hidden /> },
        ]}
      />

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {tab === 'profile' ? (
          <>
            <Card>
              <CardHeader title="Profile" description="Local demo identity for this build." />
              <CardBody>
                <div className="space-y-3">
                  <Field label="Name">
                    <Input
                      value={settings.profile.name}
                      onChange={(event) => settingsQuery.data && api.settings.update({ profile: { ...settings.profile, name: event.target.value } })}
                    />
                  </Field>
                  <Field label="Email" hint="Demo only. No email is sent or verified.">
                    <Input
                      value={settings.profile.email}
                      onChange={(event) => settingsQuery.data && api.settings.update({ profile: { ...settings.profile, email: event.target.value } })}
                    />
                  </Field>
                  <Field label="Timezone" hint="Used for schedule triggers and briefing labels.">
                    <Select
                      value={settings.profile.timezone}
                      onChange={(event) => settingsQuery.data && api.settings.update({ profile: { ...settings.profile, timezone: event.target.value } })}
                    >
                      {timezones.map((zone) => (
                        <option key={zone} value={zone}>
                          {zone}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Locale">
                    <Select
                      value={settings.profile.locale}
                      onChange={(event) => settingsQuery.data && api.settings.update({ profile: { ...settings.profile, locale: event.target.value } })}
                    >
                      <option value="en-GB">en-GB</option>
                      <option value="en-US">en-US</option>
                      <option value="de-DE">de-DE</option>
                    </Select>
                  </Field>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5">
                    <div>
                      <p className="text-[11px] font-medium text-text">Demo role</p>
                      <p className="text-[10px] text-muted">Founder can act; Viewer is read-only.</p>
                    </div>
                    <div className="flex gap-1">
                      {(['founder', 'viewer'] as const).map((role) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => demo.setRole(role)}
                          aria-pressed={prefs.role === role}
                          className={`rounded-md border px-2 py-1 text-[11px] font-medium capitalize ${
                            prefs.role === role ? 'border-accent bg-accent-soft text-accent-fg' : 'border-border bg-surface text-text-2'
                          }`}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Button onClick={saveProfile} loading={busy === 'profile'}>
                    Save profile
                  </Button>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="About this account" description="What the demo platform knows." />
              <CardBody>
                <dl className="space-y-2 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Account type</dt>
                    <dd className="text-text-2">Single Founder · private platform</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Billing</dt>
                    <dd className="text-text-2">Not applicable</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Tenant model</dt>
                    <dd className="text-text-2">None — no public signup</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Session storage</dt>
                    <dd className="text-text-2">Browser local demo storage</dd>
                  </div>
                </dl>
                <p className="mt-3 text-[10px] text-muted">
                  No marketing pages, public signup, tenant management, or billing exist in this product.
                </p>
              </CardBody>
            </Card>
          </>
        ) : null}

        {tab === 'preferences' ? (
          <>
            <Card>
              <CardHeader title="Theme" description="Applies immediately across the app." />
              <CardBody>
                <div className="flex gap-2">
                  {(['light', 'dark'] as const).map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => demo.setTheme(theme)}
                      aria-pressed={prefs.theme === theme}
                      className={`flex-1 rounded-lg border p-3 text-left transition-colors ${
                        prefs.theme === theme ? 'border-accent bg-accent-soft' : 'border-border bg-surface hover:bg-surface-2'
                      }`}
                    >
                      <p className="text-sm font-medium capitalize text-text">{theme}</p>
                      <p className="text-[10px] text-muted">{theme === 'light' ? 'Warm paper surfaces' : 'Graphite and deep teal'}</p>
                    </button>
                  ))}
                </div>
                <div className="mt-3 rounded-lg bg-surface-2 p-2.5 text-[10px] text-muted">
                  Current theme: {prefs.theme}. You can also toggle it from the sidebar or the command palette.
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Notifications" description="Local preferences. No email or push is delivered." />
              <CardBody>
                <div className="space-y-1.5">
                  <Checkbox
                    label="Approval requests"
                    description="Show urgent approvals prominently."
                    checked={settings.preferences.notifyApprovals}
                    onChange={(checked) => void savePreferences({ notifyApprovals: checked })}
                  />
                  <Checkbox
                    label="Agent status changes"
                    description="Highlight blocked, waiting, and unknown agents."
                    checked={settings.preferences.notifyAgentStatus}
                    onChange={(checked) => void savePreferences({ notifyAgentStatus: checked })}
                  />
                  <Checkbox
                    label="Integration alerts"
                    description="Flag degraded connectors and failed syncs."
                    checked={settings.preferences.notifyIntegrationAlerts}
                    onChange={(checked) => void savePreferences({ notifyIntegrationAlerts: checked })}
                  />
                </div>
                <Field label="Email digest" className="mt-3">
                  <Select
                    value={settings.preferences.emailDigest}
                    onChange={(event) => void savePreferences({ emailDigest: event.target.value as 'off' | 'daily' | 'weekly' })}
                  >
                    <option value="off">Off</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </Select>
                </Field>
                <p className="mt-2 text-[10px] text-muted">Digest delivery is out of scope in this UI-only build; the preference is stored locally.</p>
              </CardBody>
            </Card>
          </>
        ) : null}

        {tab === 'security' ? (
          <>
            <Card>
              <CardHeader title="Session overview" description="Local demo session details." icon={<ShieldCheck className="h-4 w-4" />} />
              <CardBody>
                <dl className="space-y-2 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Session ID</dt>
                    <dd className="font-mono text-text-2">{settings.session.sessionId}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Started</dt>
                    <dd className="text-text-2">{fullDate(settings.session.startedAt)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Last active</dt>
                    <dd className="text-text-2">{fullDate(settings.session.lastActiveAt)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Device</dt>
                    <dd className="text-text-2">{settings.session.device}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Two-factor authentication</dt>
                    <dd>
                      <Badge tone={settings.session.twoFactor === 'enabled' ? 'success' : 'neutral'} dot>
                        {settings.session.twoFactor === 'enabled' ? 'Enabled' : 'Not enabled'}
                      </Badge>
                    </dd>
                  </div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="danger" onClick={() => setConfirmSignOut(true)}>
                    <LogOut className="h-3.5 w-3.5" aria-hidden />
                    Sign out (simulated)
                  </Button>
                  <Button variant="secondary" onClick={() => navigate('/approvals')}>
                    Review pending approvals
                  </Button>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Security boundaries" description="What this build does and does not do." />
              <CardBody>
                <ul className="space-y-2 text-[11px] text-text-2">
                  <li className="flex items-start gap-2">
                    <CheckCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-fg" aria-hidden />
                    Every consequential action is confirmed and labelled as a local demo action.
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-fg" aria-hidden />
                    Import refuses secret-like values and never executes code.
                  </li>
                  <li className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn-fg" aria-hidden />
                    Real authentication, OAuth, secrets storage, and deployment are out of scope.
                  </li>
                  <li className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn-fg" aria-hidden />
                    The Viewer demo role demonstrates permission-denied states across the app.
                  </li>
                </ul>
              </CardBody>
            </Card>
          </>
        ) : null}

        {tab === 'health' ? (
          <>
            <Card>
              <CardHeader title="System health" description="Local service state in this build." icon={<HeartPulse className="h-4 w-4" />} />
              <CardBody>
                <ul className="space-y-2">
                  <li className="flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-2">
                    <span className="text-[11px] text-text-2">Control plane (mock adapter)</span>
                    <Badge tone="success" dot>
                      {settings.health.controlPlane}
                    </Badge>
                  </li>
                  <li className="flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-2">
                    <span className="text-[11px] text-text-2">Event inbox</span>
                    <Badge tone="success" dot>
                      {settings.health.eventInbox}
                    </Badge>
                  </li>
                  <li className="flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-2">
                    <span className="text-[11px] text-text-2">Workflow engine (n8n)</span>
                    <Badge tone="neutral" dot>
                      not running
                    </Badge>
                  </li>
                </ul>
                <Button
                  variant="secondary"
                  className="mt-3"
                  loading={busy === 'backup'}
                  onClick={async () => {
                    setBusy('check');
                    await settingsQuery.refresh();
                    toast({ title: 'Health refreshed', description: 'Local service probes re-ran against the control plane.', variant: 'success' });
                    setBusy(null);
                  }}
                >
                  Check health
                </Button>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Automation engine (n8n)" description="Real health check against the configured engine." icon={<Plug className="h-4 w-4" />} />
              <CardBody>
                {engineStatus ? (
                  <div className="space-y-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted">Engine URL</span>
                      <span className="font-mono text-text-2">{engineStatus.baseUrl ?? 'not configured'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted">State</span>
                      <Badge tone={engineStatus.running ? 'success' : 'neutral'} dot>
                        {engineStatus.running ? 'running' : engineStatus.workflowEngine.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    {engineTest ? (
                      <div className={`rounded-lg p-2.5 ${engineTest.healthy ? 'bg-success-soft/70 text-success-fg' : 'bg-warn-soft/70 text-warn-fg'}`}>
                        <p className="font-semibold">{engineTest.healthy ? 'Health check succeeded' : 'Health check failed'}</p>
                        <p className="mt-0.5 leading-relaxed opacity-90">
                          HTTP {engineTest.httpStatus ?? engineTest.error ?? 'n/a'} · {engineTest.durationMs}ms
                        </p>
                      </div>
                    ) : null}
                    <Button
                      variant="secondary"
                      loading={busy === 'engine'}
                      disabled={apiMode() !== 'remote' || !sessionUser()}
                      title={apiMode() !== 'remote' ? 'Start the control plane to test the engine' : undefined}
                      onClick={async () => {
                        setBusy('engine');
                        try {
                          const result = await api.engine.testHealth();
                          setEngineTest(result.data);
                          toast({
                            title: result.data.healthy ? 'Engine is healthy' : 'Engine health check failed',
                            description: `HTTP ${result.data.httpStatus ?? result.data.error ?? 'n/a'} in ${result.data.durationMs}ms.`,
                            variant: result.data.healthy ? 'success' : 'warning',
                          });
                          settingsQuery.refresh();
                        } catch (caught) {
                          toast({ title: 'Engine test failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
                        } finally {
                          setBusy(null);
                        }
                      }}
                    >
                      Test engine health
                    </Button>
                    <p className="text-[10px] text-muted">
                      Set N8N_BASE_URL / N8N_API_KEY in the environment. Without them the adapter
                      reports “not configured” instead of pretending to run.
                    </p>
                  </div>
                ) : (
                  <LoadingState rows={2} label="Reading engine state" />
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Backups" description="Status and schedule for the demo store." />
              <CardBody>
                <dl className="space-y-2 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Last backup</dt>
                    <dd className="text-text-2">{fullDate(settings.backups.lastBackupAt)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Status</dt>
                    <dd>
                      <Badge tone={settings.backups.lastBackupStatus === 'success' ? 'success' : 'warn'} dot>
                        {settings.backups.lastBackupStatus}
                      </Badge>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Schedule</dt>
                    <dd className="text-text-2">{settings.backups.schedule}</dd>
                  </div>
                </dl>
                <Button variant="secondary" className="mt-3" onClick={runBackup} loading={busy === 'backup'}>
                  Run backup check (simulated)
                </Button>
                <p className="mt-2 text-[10px] text-muted">
                  Restore is out of scope for this UI-only build. No data leaves the browser.
                </p>
              </CardBody>
            </Card>
          </>
        ) : null}

        {tab === 'data' ? (
          <>
            <Card>
              <CardHeader title="Export configuration" description="Download the local demo registry as JSON." icon={<Download className="h-4 w-4" />} />
              <CardBody>
                <Button onClick={exportConfig} loading={busy === 'export'}>
                  Export configuration JSON
                </Button>
                <p className="mt-2 text-[10px] text-muted">
                  The export contains projects, agents, workflows, and integrations. It never contains credentials or
                  secrets.
                </p>
                <div className="mt-3 border-t border-border pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Sample schema</p>
                    <Button size="sm" variant="ghost" onClick={copySample}>
                      <Copy className="h-3 w-3" aria-hidden />
                      Copy sample
                    </Button>
                  </div>
                  <pre className="mt-1.5 max-h-44 overflow-auto rounded-lg bg-surface-2 p-2.5 font-mono text-[10px] leading-relaxed text-text-2">
{`{
  "schemaVersion": "zmd.config.v1",
  "exportedAt": "2026-12-12T09:30:00.000Z",
  "app": "Zara My Digi",
  "projects": [ { "...": "Project" } ],
  "agents": [ { "...": "Agent" } ],
  "workflows": [ { "...": "Workflow" } ],
  "integrations": [ { "...": "Integration" } ]
}`}
                  </pre>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Import configuration" description="Paste JSON or choose a file. Validation runs first; nothing is applied automatically." icon={<Upload className="h-4 w-4" />} />
              <CardBody>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) readFile(file);
                      }}
                    />
                    <Button variant="secondary" onClick={() => fileRef.current?.click()}>
                      <Upload className="h-3.5 w-3.5" aria-hidden />
                      Choose file
                    </Button>
                    <span className="text-[10px] text-muted">or paste the package below</span>
                  </div>

                  <Field label="Configuration package" hint="schemaVersion must be zmd.config.v1. Secret-like values are refused.">
                    <Textarea
                      className="font-mono text-[11px]"
                      rows={7}
                      value={importText}
                      onChange={(event) => {
                        setImportText(event.target.value);
                        setPreview(null);
                      }}
                      placeholder='{"schemaVersion":"zmd.config.v1", ...}'
                    />
                  </Field>

                  {localGuard ? (
                    <Banner variant="danger" title="Secret-like content detected">
                      The pasted text mentions secrets or credentials. Secrets are never imported — remove them before
                      validating.
                    </Banner>
                  ) : null}

                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={validateImport} loading={busy === 'validate'} disabled={!importText.trim()}>
                      Validate
                    </Button>
                    <Button
                      onClick={() => setConfirmApply(true)}
                      disabled={!preview?.valid || prefs.role === 'viewer' || Boolean(localGuard)}
                      title={!preview?.valid ? 'Validate a package first' : prefs.role === 'viewer' ? 'Founder role required' : undefined}
                    >
                      Apply (simulated)
                    </Button>
                    <Button variant="ghost" onClick={() => { setImportText(''); setPreview(null); }} disabled={!importText}>
                      Clear
                    </Button>
                  </div>

                  {preview ? (
                    <div className="rounded-lg border border-border p-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={preview.valid ? 'success' : 'danger'} dot>
                          {preview.valid ? 'Valid' : 'Invalid'}
                        </Badge>
                        <span className="text-[10px] text-muted">schema {preview.detectedVersion || 'unknown'}</span>
                      </div>
                      {preview.errors.length > 0 ? (
                        <ul className="mt-2 space-y-1 text-[10px] text-danger-fg">
                          {preview.errors.map((message) => (
                            <li key={message}>· {message}</li>
                          ))}
                        </ul>
                      ) : null}
                      {preview.warnings.length > 0 ? (
                        <ul className="mt-1.5 space-y-1 text-[10px] text-warn-fg">
                          {preview.warnings.map((message) => (
                            <li key={message}>· {message}</li>
                          ))}
                        </ul>
                      ) : null}
                      {preview.valid ? (
                        <dl className="mt-2 grid grid-cols-3 gap-2 text-[10px]">
                          <div>
                            <dt className="text-muted">Projects</dt>
                            <dd className="tabular-nums text-text">{preview.summary.projects}</dd>
                          </div>
                          <div>
                            <dt className="text-muted">Agents</dt>
                            <dd className="tabular-nums text-text">{preview.summary.agents}</dd>
                          </div>
                          <div>
                            <dt className="text-muted">Workflows</dt>
                            <dd className="tabular-nums text-text">{preview.summary.workflows}</dd>
                          </div>
                          <div>
                            <dt className="text-muted">Integrations</dt>
                            <dd className="tabular-nums text-text">{preview.summary.integrations}</dd>
                          </div>
                          <div>
                            <dt className="text-muted">Tasks</dt>
                            <dd className="tabular-nums text-text">{preview.summary.tasks}</dd>
                          </div>
                          <div>
                            <dt className="text-muted">Knowledge</dt>
                            <dd className="tabular-nums text-text">{preview.summary.knowledge}</dd>
                          </div>
                        </dl>
                      ) : null}
                    </div>
                  ) : null}

                  <p className="text-[10px] text-muted">
                    The importer validates structure and refuses secret-like values. It never executes code from the
                    package. Applying writes only to this browser’s local demo store.
                  </p>
                </div>
              </CardBody>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader title="Local demo data" description="Reset everything stored in this browser." />
              <CardBody>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="danger" onClick={() => setConfirmReset(true)}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    Reset all local demo data
                  </Button>
                  <span className="text-[10px] text-muted">
                    Clears preferences, decisions, local edits, and stored demo records. The original fixtures reload.
                  </span>
                </div>
              </CardBody>
            </Card>

            {prefs.role === 'viewer' ? (
              <div className="lg:col-span-2">
                <PermissionDenied description="Applying configuration packages requires the Founder role. Switch roles in the command palette (⌘K)." />
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <p className="mt-4 text-[11px] text-muted">
        Tip: <Kbd>⌘K</Kbd> opens the command palette with the simulation controls (offline, stale, error, demo role).
      </p>

      <ConfirmDialog
        open={confirmSignOut}
        onClose={() => setConfirmSignOut(false)}
        onConfirm={() => {
          setConfirmSignOut(false);
          toast({ title: 'Sign out simulated', description: 'No session was destroyed because this build has no real authentication.', variant: 'info' });
        }}
        title="Sign out?"
        description="This is a simulated action. This build has no real authentication, so nothing is destroyed."
        confirmLabel="Sign out (simulated)"
      />

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          demo.reset();
          store.reset();
          window.location.reload();
        }}
        title="Reset all local demo data?"
        description="Preferences, decisions, and local edits are cleared. The original deterministic fixtures reload on next launch."
        confirmLabel="Reset demo data"
        variant="danger"
      />

      <ConfirmDialog
        open={confirmApply}
        onClose={() => setConfirmApply(false)}
        onConfirm={applyImport}
        title="Apply this configuration package?"
        description="The package replaces local projects, agents, workflows, and integrations in this browser. Secrets are refused; code is never executed."
        confirmLabel="Apply (simulated)"
        busy={busy === 'apply'}
      />
    </div>
  );
}
