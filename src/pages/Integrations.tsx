import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plug, Search, Link2, Unlink, RefreshCw, AlertTriangle } from 'lucide-react';
import { PageHeader } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState, Banner, PermissionDenied } from '../components/ui/feedback';
import { Modal, ConfirmDialog, Drawer } from '../components/ui/overlays';
import { Field, Input } from '../components/ui/form';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo, fullDate } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import { useDemoPrefs } from '../lib/demo';
import type { Integration } from '../types';

const categories = [
  { value: 'all', label: 'All categories' },
  { value: 'source_control', label: 'Source control' },
  { value: 'storage', label: 'Storage' },
  { value: 'spreadsheet', label: 'Spreadsheets' },
  { value: 'automation', label: 'Automation' },
  { value: 'hosting', label: 'Hosting' },
  { value: 'social', label: 'Social' },
];

const statuses = [
  { value: 'all', label: 'All statuses' },
  { value: 'connected', label: 'Connected' },
  { value: 'needs_attention', label: 'Needs attention' },
  { value: 'disconnected', label: 'Disconnected' },
  { value: 'unavailable', label: 'Unavailable' },
];

const statusTone: Record<Integration['status'], 'success' | 'warn' | 'danger' | 'neutral'> = {
  connected: 'success',
  needs_attention: 'warn',
  disconnected: 'danger',
  unavailable: 'neutral',
};

const modeTone: Record<string, 'success' | 'warn' | 'neutral'> = {
  available: 'success',
  read_only: 'warn',
  unavailable: 'neutral',
};

export function Integrations() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const prefs = useDemoPrefs();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [connectTarget, setConnectTarget] = useState<Integration | null>(null);
  const [connectAccount, setConnectAccount] = useState('');
  const [connectScopes, setConnectScopes] = useState<string[]>([]);
  const [disconnectTarget, setDisconnectTarget] = useState<Integration | null>(null);
  const [reauthTarget, setReauthTarget] = useState<Integration | null>(null);
  const [detailTarget, setDetailTarget] = useState<Integration | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data, loading, error, refresh } = useDemoQuery(
    () =>
      api.integrations.list({
        query,
        category: category === 'all' ? undefined : category,
        status: status === 'all' ? undefined : status,
      }),
    [query, category, status],
  );

  const openConnect = (integration: Integration) => {
    setConnectTarget(integration);
    setConnectAccount(integration.account === 'Not connected' ? '' : integration.account);
    setConnectScopes(integration.scopes.filter((scope) => !scope.includes('publish')));
  };

  const submitConnect = async () => {
    if (!connectTarget) return;
    setSubmitting(true);
    try {
      await api.integrations.connect(connectTarget.id, connectAccount, connectScopes);
      toast({
        title: 'Connected (simulated)',
        description: `${connectTarget.providerLabel} is marked connected in the local demo registry. No OAuth flow or API call was made.`,
        variant: 'success',
      });
      setConnectTarget(null);
      refresh();
    } catch (caught) {
      toast({ title: 'Connect failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const submitDisconnect = async () => {
    if (!disconnectTarget) return;
    try {
      const target = disconnectTarget;
      await api.integrations.disconnect(target.id);
      toast({
        title: 'Disconnected (simulated)',
        description: `${target.providerLabel} was marked disconnected locally.`,
        variant: 'success',
        action: {
          label: 'Undo',
          onClick: () => {
            void api.integrations
              .connect(target.id, target.account, target.scopes)
              .then(() => refresh())
              .catch(() => undefined);
          },
        },
      });
      setDisconnectTarget(null);
      refresh();
    } catch (caught) {
      toast({ title: 'Disconnect failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const submitReauth = async () => {
    if (!reauthTarget) return;
    try {
      await api.integrations.reauthorize(reauthTarget.id);
      toast({ title: 'Reauthorized (simulated)', description: `${reauthTarget.providerLabel} is healthy again in the local registry.`, variant: 'success' });
      setReauthTarget(null);
      refresh();
    } catch (caught) {
      toast({ title: 'Reauthorize failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Control · Providers"
        title="Integration Hub"
        description="Connected accounts, granted scopes, capabilities, health, and sync status. Connect, disconnect, and reauthorize are simulated — no OAuth flow or provider API call is made."
      />

      <Banner variant="info" title="Simulated provider actions" className="mb-4">
        Connections are local registry entries only. Real credentials and secrets are never requested or stored, and
        unavailable capabilities are shown explicitly.
      </Banner>

      <Card>
        <div className="grid gap-2 border-b border-border p-3 md:grid-cols-[1fr_190px_190px_auto] md:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search providers, accounts, actions…"
              aria-label="Search integrations"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label="Filter by category"
            className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm shadow-sm focus:border-accent focus:outline-none"
          >
            {categories.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter by status"
            className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm shadow-sm focus:border-accent focus:outline-none"
          >
            {statuses.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setCategory('all'); setStatus('all'); }}>
            Clear filters
          </Button>
        </div>

        {loading ? (
          <LoadingState rows={5} label="Loading provider registry" />
        ) : error || !data ? (
          <div className="p-4">
            <ErrorState title="Integrations could not load" description={error ?? 'The integration service returned no data.'} onRetry={refresh} onReset={() => window.location.reload()} />
          </div>
        ) : data.length === 0 ? (
          <EmptyState icon={<Plug className="h-4 w-4" />} title="No integrations match these filters" action={<Button variant="secondary" size="sm" onClick={() => { setQuery(''); setCategory('all'); setStatus('all'); }}>Clear filters</Button>} />
        ) : (
          <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
            {data.map((integration) => (
              <Card key={integration.id} className="flex flex-col">
                <CardHeader
                  title={integration.providerLabel}
                  description={integration.account}
                  actions={<Badge tone={statusTone[integration.status]} dot>{integration.status.replace(/_/g, ' ')}</Badge>}
                />
                <CardBody className="flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={integration.health === 'healthy' ? 'success' : integration.health === 'degraded' ? 'warn' : 'danger'} dot>
                      {integration.health.replace(/_/g, ' ')}
                    </Badge>
                    <Badge tone="neutral">{integration.category.replace(/_/g, ' ')}</Badge>
                    {integration.lastSyncAt ? <span className="text-[10px] text-muted">Sync {timeAgo(integration.lastSyncAt)}</span> : <span className="text-[10px] text-muted">Never synced</span>}
                  </div>
                  <ul className="mt-2 space-y-1">
                    {integration.capabilities.slice(0, 3).map((capability) => (
                      <li key={capability.action} className="flex items-start justify-between gap-2 text-[10px]">
                        <span className="min-w-0 truncate text-text-2">{capability.action}</span>
                        <Badge tone={modeTone[capability.mode] ?? 'neutral'}>{capability.mode.replace(/_/g, ' ')}</Badge>
                      </li>
                    ))}
                  </ul>
                  {integration.requiredAction ? (
                    <p className="mt-2 rounded-lg bg-warn-soft/60 p-2 text-[10px] text-warn-fg">{integration.requiredAction}</p>
                  ) : null}
                  {integration.lastError ? (
                    <p className="mt-2 rounded-lg bg-danger-soft/60 p-2 text-[10px] text-danger-fg">{integration.lastError}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {integration.projectScope.slice(0, 3).map((projectId) => (
                      <Badge key={projectId} tone="neutral">
                        {projectId.replace('prj_', '')}
                      </Badge>
                    ))}
                  </div>
                </CardBody>
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border bg-surface-2/50 px-3 py-2.5">
                  <Button size="sm" variant="secondary" onClick={() => setDetailTarget(integration)}>
                    Details
                  </Button>
                  {integration.status === 'connected' ? (
                    <Button size="sm" variant="ghost" disabled={prefs.role === 'viewer'} onClick={() => setDisconnectTarget(integration)}>
                      <Unlink className="h-3.5 w-3.5" aria-hidden />
                      Disconnect
                    </Button>
                  ) : integration.status === 'needs_attention' ? (
                    <Button size="sm" disabled={prefs.role === 'viewer'} onClick={() => setReauthTarget(integration)}>
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                      Reauthorize
                    </Button>
                  ) : integration.status === 'unavailable' ? (
                    <Button size="sm" disabled title="Provider access is not confirmed, so this connector cannot be enabled.">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                      Unavailable
                    </Button>
                  ) : integration.provider === 'n8n' ? (
                    <Button size="sm" disabled title="n8n is not running in this UI-only build, so no connection can be established.">
                      Engine not running
                    </Button>
                  ) : (
                    <Button size="sm" disabled={prefs.role === 'viewer'} onClick={() => openConnect(integration)}>
                      <Link2 className="h-3.5 w-3.5" aria-hidden />
                      Connect
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>

      {prefs.role === 'viewer' ? (
        <div className="mt-3">
          <PermissionDenied description="Connect, disconnect, and reauthorize require the Founder role. Switch roles in the command palette (⌘K)." />
        </div>
      ) : null}

      <Modal
        open={Boolean(connectTarget)}
        onClose={() => setConnectTarget(null)}
        title={`Connect ${connectTarget?.providerLabel ?? ''}`}
        description="Simulated connection. No OAuth redirect, token exchange, or API call happens."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConnectTarget(null)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={submitConnect} loading={submitting}>
              Connect (simulated)
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Account label" hint="A human-readable label for this local connection.">
            <Input value={connectAccount} onChange={(event) => setConnectAccount(event.target.value)} placeholder="founder@mydigi.example" />
          </Field>
          <div>
            <p className="mb-1.5 text-xs font-medium text-text-2">Requested scopes</p>
            <div className="space-y-1.5">
              {(connectTarget?.scopes ?? []).map((scope) => {
                const checked = connectScopes.includes(scope);
                return (
                  <label key={scope} className="flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-surface-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) =>
                        setConnectScopes((current) =>
                          event.target.checked ? [...current, scope] : current.filter((item) => item !== scope),
                        )
                      }
                      className="h-4 w-4 rounded border-border-strong accent-[var(--accent)]"
                    />
                    <span className="font-mono text-[11px] text-text-2">{scope}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <p className="rounded-lg bg-surface-2 p-2.5 text-[10px] text-muted">
            Publishing scopes are excluded by default. Unavailable capabilities remain unavailable until official
            provider access is confirmed.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        onClose={() => setDisconnectTarget(null)}
        onConfirm={submitDisconnect}
        title={`Disconnect ${disconnectTarget?.providerLabel ?? ''}?`}
        description="Local demo action. Workflows or connectors that depend on this provider will show as unavailable until reconnected."
        confirmLabel="Disconnect"
        variant="danger"
      />

      <ConfirmDialog
        open={Boolean(reauthTarget)}
        onClose={() => setReauthTarget(null)}
        onConfirm={submitReauth}
        title={`Reauthorize ${reauthTarget?.providerLabel ?? ''}?`}
        description="Simulated reauthorization. In a live deployment this would open the provider's consent screen."
        confirmLabel="Reauthorize (simulated)"
      />

      <Drawer
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.providerLabel ?? 'Integration'}
        description={detailTarget?.account}
        footer={
          detailTarget ? (
            <Button variant="secondary" onClick={() => navigate(detailTarget.projectScope[0] ? `/projects/${detailTarget.projectScope[0]}` : '/projects')}>
              Open first scoped project
            </Button>
          ) : null
        }
      >
        {detailTarget ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={statusTone[detailTarget.status]} dot>
                {detailTarget.status.replace(/_/g, ' ')}
              </Badge>
              <Badge tone={detailTarget.health === 'healthy' ? 'success' : detailTarget.health === 'degraded' ? 'warn' : 'danger'} dot>
                {detailTarget.health.replace(/_/g, ' ')}
              </Badge>
              <Badge tone="neutral">{detailTarget.category.replace(/_/g, ' ')}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-border p-2">
                <p className="text-muted">Last sync</p>
                <p className="font-medium text-text">{detailTarget.lastSyncAt ? timeAgo(detailTarget.lastSyncAt) : 'Never'}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-muted">Connected</p>
                <p className="font-medium text-text">{detailTarget.connectedAt ? fullDate(detailTarget.connectedAt) : '—'}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-muted">Rate limit</p>
                <p className="font-medium text-text">{detailTarget.rateLimit ?? 'Not recorded'}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-muted">Required action</p>
                <p className="font-medium text-text">{detailTarget.requiredAction ?? 'None'}</p>
              </div>
            </div>

            {detailTarget.lastError ? (
              <p className="rounded-lg bg-danger-soft/60 p-2.5 text-[11px] text-danger-fg">Last error: {detailTarget.lastError}</p>
            ) : null}

            <div>
              <p className="mb-1 text-xs font-semibold text-text">Granted scopes</p>
              <div className="flex flex-wrap gap-1.5">
                {detailTarget.scopes.length === 0 ? (
                  <span className="text-[11px] text-muted">No scopes granted.</span>
                ) : (
                  detailTarget.scopes.map((scope) => (
                    <Badge key={scope} tone="neutral">
                      <span className="font-mono">{scope}</span>
                    </Badge>
                  ))
                )}
              </div>
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold text-text">Capabilities</p>
              <ul className="space-y-1.5">
                {detailTarget.capabilities.map((capability) => (
                  <li key={capability.action} className="flex items-start justify-between gap-2 rounded-lg border border-border px-2.5 py-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-text">{capability.action}</p>
                      {capability.note ? <p className="mt-0.5 text-[10px] text-muted">{capability.note}</p> : null}
                    </div>
                    <Badge tone={modeTone[capability.mode] ?? 'neutral'}>{capability.mode.replace(/_/g, ' ')}</Badge>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold text-text">Project scope</p>
              <div className="flex flex-wrap gap-1.5">
                {detailTarget.projectScope.map((projectId) => (
                  <Badge key={projectId} tone="accent">
                    {projectId.replace('prj_', '')}
                  </Badge>
                ))}
              </div>
            </div>

            <p className="rounded-lg bg-surface-2 p-2.5 text-[10px] text-muted">
              No credentials are stored in this UI. A live deployment exchanges tokens server-side through the control
              plane, never in the browser.
            </p>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
