import { useCallback, useEffect, useState } from 'react';
import { Plus, Send, Trash2, KeyRound, Plug, AlertTriangle } from 'lucide-react';
import { Button, IconButton } from '../ui/button';
import { Badge } from '../ui/badge';
import { Card, CardHeader, CardBody } from '../ui/card';
import { EmptyState, Banner } from '../ui/feedback';
import { Modal } from '../ui/overlays';
import { Field, Input, Select } from '../ui/form';
import { useToast } from '../ui/toast';
import { api } from '../../services';
import { useDemoPrefs } from '../../lib/demo';
import { apiMode } from '../../services/remote';
import { timeAgo } from '../../lib/utils';
import type { WebhookEndpoint } from '../../types';

/**
 * Control-plane webhook management. These calls hit the real API — there is no
 * local fallback, so the panel states exactly what is needed when the plane is
 * down instead of pretending a webhook was created or delivered.
 */
export function WebhooksPanel() {
  const { toast } = useToast();
  const prefs = useDemoPrefs();
  const [endpoints, setEndpoints] = useState<WebhookEndpoint[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [secretFor, setSecretFor] = useState<{ name: string; secret: string | null } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const remote = apiMode() === 'remote';

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const result = await api.webhooks.list();
      setEndpoints(result.data);
    } catch (caught) {
      setEndpoints([]);
      setLoadError(caught instanceof Error ? caught.message : 'The control plane refused the request.');
    }
  }, []);

  useEffect(() => {
    if (remote) void load();
    else setEndpoints([]);
  }, [remote, load, prefs.role]);

  const execute = async (endpoint: WebhookEndpoint) => {
    setBusy(endpoint.id);
    try {
      const result = await api.webhooks.execute(endpoint.id, { triggeredBy: 'Workflow Studio' });
      toast({
        title: result.data.delivered ? 'Webhook delivered' : 'Delivery failed',
        description: `${endpoint.method} ${endpoint.url} → ${result.data.delivery.httpStatus ?? result.data.delivery.error ?? 'no response'} in ${result.data.delivery.durationMs}ms (attempt ${result.data.attempts}).`,
        variant: result.data.delivered ? 'success' : 'warning',
      });
      void load();
    } catch (caught) {
      toast({ title: 'Execute failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const revealSecret = async (endpoint: WebhookEndpoint) => {
    try {
      const result = await api.webhooks.secret(endpoint.id);
      setSecretFor({ name: endpoint.name, secret: result.data.secret });
    } catch (caught) {
      toast({ title: 'Could not read secret', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const remove = async (endpoint: WebhookEndpoint) => {
    try {
      await api.webhooks.remove(endpoint.id);
      toast({ title: 'Webhook removed', description: endpoint.name, variant: 'success' });
      void load();
    } catch (caught) {
      toast({ title: 'Delete failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  if (!remote) {
    return (
      <Card className="mt-4">
        <CardHeader title="Webhooks & delivery" description="Requires the control plane" icon={<Plug className="h-4 w-4" />} />
        <CardBody>
          <div className="flex items-start gap-2.5 rounded-lg border border-warn/25 bg-warn-soft/60 p-3 text-xs text-warn-fg">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p className="leading-relaxed">
              Webhook endpoints live on the control plane, so there is nothing to list in local demo
              mode. Start the API (<code className="font-mono">npm run server</code>) to configure
              inbound and outbound webhooks and run real deliveries.
            </p>
          </div>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card className="mt-4">
      <CardHeader
        title="Webhooks & delivery"
        description="Inbound endpoints are signature-verified; outbound deliveries are real HTTP calls with bounded retries."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)} disabled={prefs.role === 'viewer'}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New webhook
          </Button>
        }
      />
      <CardBody>
        {loadError ? (
          <Banner variant="danger" title="Webhook list could not load">{loadError}</Banner>
        ) : endpoints && endpoints.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left">
              <thead>
                <tr className="border-b border-border bg-surface-2/40 text-[10px] uppercase tracking-[0.1em] text-muted">
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Direction</th>
                  <th className="px-3 py-2 font-medium">Target</th>
                  <th className="px-3 py-2 font-medium">State</th>
                  <th className="px-3 py-2 font-medium">Last delivery</th>
                  <th className="px-3 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {endpoints.map((endpoint) => (
                  <tr key={endpoint.id} className="hover:bg-surface-2/40">
                    <td className="px-3 py-2.5">
                      <p className="text-xs font-medium text-text">{endpoint.name}</p>
                      <p className="font-mono text-[10px] text-muted">{endpoint.id}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={endpoint.direction === 'inbound' ? 'info' : 'accent'} dot>
                        {endpoint.direction}
                      </Badge>
                    </td>
                    <td className="max-w-[220px] px-3 py-2.5">
                      <p className="truncate font-mono text-[11px] text-text-2">
                        {endpoint.method} {endpoint.path ? `/hooks/${endpoint.path}` : endpoint.url}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={endpoint.enabled ? 'success' : 'neutral'} dot>
                        {endpoint.enabled ? 'enabled' : 'disabled'}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-muted">
                      {endpoint.lastDeliveryAt ? `${endpoint.lastDeliveryStatus} · ${timeAgo(endpoint.lastDeliveryAt)}` : 'never'}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        {endpoint.direction === 'outbound' ? (
                          <IconButton
                            label={`Execute ${endpoint.name}`}
                            onClick={() => void execute(endpoint)}
                            disabled={prefs.role === 'viewer' || busy === endpoint.id}
                          >
                            <Send className="h-4 w-4" aria-hidden />
                          </IconButton>
                        ) : (
                          <IconButton label={`Reveal signing secret for ${endpoint.name}`} onClick={() => void revealSecret(endpoint)} disabled={prefs.role === 'viewer'}>
                            <KeyRound className="h-4 w-4" aria-hidden />
                          </IconButton>
                        )}
                        <IconButton
                          label={`Delete ${endpoint.name}`}
                          onClick={() => void remove(endpoint)}
                          disabled={prefs.role === 'viewer'}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            compact
            title="No webhooks configured"
            description="Create an inbound endpoint for structured agent/vendor events, or an outbound endpoint for real deliveries."
            icon={<Plug className="h-4 w-4" />}
            action={
              <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)} disabled={prefs.role === 'viewer'}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
                New webhook
              </Button>
            }
          />
        )}
        {prefs.role === 'viewer' ? (
          <p className="mt-2 text-[10px] text-muted">Webhook management requires the Founder role.</p>
        ) : null}
      </CardBody>

      <WebhookCreateModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => void load()} />
      <Modal open={Boolean(secretFor)} onClose={() => setSecretFor(null)} title={`Signing secret — ${secretFor?.name ?? ''}`} description="Share this only with the system that posts to the inbound endpoint." size="sm" footer={<Button variant="secondary" onClick={() => setSecretFor(null)}>Close</Button>}>
        <p className="break-all rounded-lg bg-surface-2 p-2.5 font-mono text-[11px] text-text-2">{secretFor?.secret ?? 'No secret configured.'}</p>
        <p className="mt-2 text-[10px] text-muted">
          Requests must send <span className="font-mono">x-zmd-timestamp</span> and
          <span className="font-mono"> x-zmd-signature: sha256=HMAC(secret, timestamp + '.' + body)</span> within a 5-minute window.
        </p>
      </Modal>
    </Card>
  );
}

function WebhookCreateModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: '',
    direction: 'outbound' as 'inbound' | 'outbound',
    method: 'POST' as 'GET' | 'POST',
    path: '',
    url: '',
    attempts: 2,
    backoffSeconds: 30,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (form.name.trim().length < 3) nextErrors.name = 'A name of at least 3 characters is required.';
    if (form.direction === 'outbound' && !/^https?:\/\//i.test(form.url.trim())) {
      nextErrors.url = 'Outbound webhooks need an absolute http(s) URL.';
    }
    if (form.direction === 'inbound' && !/^[a-z0-9-]{3,}$/i.test(form.path.trim())) {
      nextErrors.path = 'Inbound hooks need a path slug (letters, numbers, dashes).';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      const result = await api.webhooks.create({
        name: form.name,
        direction: form.direction,
        method: form.method,
        path: form.direction === 'inbound' ? form.path.trim().toLowerCase() : undefined,
        url: form.direction === 'outbound' ? form.url.trim() : undefined,
        retry: { attempts: form.attempts, backoffSeconds: form.backoffSeconds },
        enabled: true,
      });
      toast({
        title: 'Webhook configured',
        description:
          form.direction === 'inbound'
            ? `POST /hooks/${form.path} is live. The signing secret was generated server-side — reveal it from the list.`
            : `${form.url} will receive signed deliveries.`,
        variant: 'success',
      });
      onClose();
      onCreated();
      void result;
    } catch (caught) {
      toast({ title: 'Could not create webhook', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New webhook"
      description="Inbound endpoints are public and signature-verified; outbound deliveries are real HTTP calls."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={submit} loading={submitting}>
            Configure webhook
          </Button>
        </>
      }
    >
      <form className="space-y-3" onSubmit={submit}>
        <Field label="Name" htmlFor="wh-name" error={errors.name} required>
          <Input id="wh-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Vendor schema events" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Direction" htmlFor="wh-direction">
            <Select id="wh-direction" value={form.direction} onChange={(event) => setForm({ ...form, direction: event.target.value as 'inbound' | 'outbound' })}>
              <option value="outbound">Outbound (we deliver)</option>
              <option value="inbound">Inbound (we receive)</option>
            </Select>
          </Field>
          <Field label="Method" htmlFor="wh-method">
            <Select id="wh-method" value={form.method} onChange={(event) => setForm({ ...form, method: event.target.value as 'GET' | 'POST' })}>
              <option value="POST">POST</option>
              <option value="GET">GET</option>
            </Select>
          </Field>
        </div>
        {form.direction === 'inbound' ? (
          <Field label="Inbound path" htmlFor="wh-path" hint="Public endpoint: /hooks/<path>" error={errors.path} required>
            <Input id="wh-path" value={form.path} onChange={(event) => setForm({ ...form, path: event.target.value })} placeholder="vendor-schema-events" />
          </Field>
        ) : (
          <Field label="Target URL" htmlFor="wh-url" hint="Deliveries are signed and retried." error={errors.url} required>
            <Input id="wh-url" value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="https://example.com/hook" />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Retry attempts" hint="0–5 additional attempts.">
            <Input type="number" min={0} max={5} value={form.attempts} onChange={(event) => setForm({ ...form, attempts: Number(event.target.value) || 0 })} />
          </Field>
          <Field label="Backoff (s)">
            <Input type="number" min={1} value={form.backoffSeconds} onChange={(event) => setForm({ ...form, backoffSeconds: Number(event.target.value) || 1 })} />
          </Field>
        </div>
        <p className="rounded-lg bg-surface-2 p-2.5 text-[10px] leading-relaxed text-muted">
          Delivery failures are recorded with their HTTP status or error — the UI reports exactly what
          happened and never claims a delivery that did not occur. Credentials are references only;
          no secret is stored.
        </p>
      </form>
    </Modal>
  );
}
