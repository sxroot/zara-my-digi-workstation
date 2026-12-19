import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Search, Copy, ExternalLink } from 'lucide-react';
import { PageHeader } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState, Banner } from '../components/ui/feedback';
import { Drawer } from '../components/ui/overlays';
import { Select } from '../components/ui/form';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo, fullDate } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import type { KnowledgeItem } from '../types';

const types = [
  { value: 'all', label: 'All types' },
  { value: 'document', label: 'Documents' },
  { value: 'note', label: 'Notes' },
  { value: 'decision', label: 'Decisions' },
  { value: 'resource', label: 'Resources' },
  { value: 'evidence', label: 'Evidence' },
];

export function Knowledge() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [projectId, setProjectId] = useState('all');
  const [source, setSource] = useState('all');
  const [agent, setAgent] = useState('all');
  const [topic, setTopic] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);

  const projectsQuery = useDemoQuery(() => api.projects.list(), []);
  const tasksQuery = useDemoQuery(() => api.projectTasks.allTasks(), []);

  const { data, loading, error, refresh } = useDemoQuery(
    () =>
      api.knowledge.search({
        q: query,
        type: type === 'all' ? undefined : type,
        projectId: projectId === 'all' ? undefined : projectId,
        source: source === 'all' ? undefined : source,
        agent: agent === 'all' ? undefined : agent,
        topic: topic === 'all' ? undefined : topic,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    [query, type, projectId, source, agent, topic, dateFrom, dateTo],
  );

  const projectNames = useMemo(
    () => new Map((projectsQuery.data ?? []).map((project) => [project.id, project.name])),
    [projectsQuery.data],
  );
  const taskById = useMemo(() => new Map((tasksQuery.data ?? []).map((task) => [task.id, task])), [tasksQuery.data]);

  const owners = useMemo(
    () => Array.from(new Set((data ?? []).map((item) => item.owner))),
    [data],
  );
  const topics = useMemo(
    () => Array.from(new Set((data ?? []).map((item) => item.topic))),
    [data],
  );

  const detail = detailId ? (data ?? []).find((item) => item.id === detailId) : undefined;

  const clearFilters = () => {
    setQuery('');
    setType('all');
    setProjectId('all');
    setSource('all');
    setAgent('all');
    setTopic('all');
    setDateFrom('');
    setDateTo('');
  };

  const copyCitation = (item: KnowledgeItem) => {
    const citation = `${item.title} — ${item.sourceLabel}, updated ${fullDate(item.updatedAt)} (owner: ${item.owner}). Zara My Digi knowledge item ${item.id}.`;
    void navigator.clipboard
      ?.writeText(citation)
      .then(() => toast({ title: 'Citation copied', description: 'Paste it into a note or briefing.', variant: 'success' }))
      .catch(() => toast({ title: 'Clipboard unavailable', description: 'Select the text manually to copy it.', variant: 'warning' }));
  };

  const sourceLabel = (value: string) =>
    ({
      github: 'GitHub',
      drive: 'Google Drive',
      sheets: 'Google Sheets',
      n8n: 'n8n',
      manual: 'Manual',
      agent: 'Agent record',
    })[value] ?? value;

  return (
    <div>
      <PageHeader
        eyebrow="Reference · Evidence"
        title="Knowledge Center"
        description="Search documents, notes, decisions, resources, and evidence across projects. Each item shows its source, owner, update time, freshness, and linked records."
      />

      <Banner variant="info" title="Safe sample content" className="mb-4">
        All knowledge items are deterministic demo content. No real repository, document, or provider data is retrieved.
      </Banner>

      <Card>
        <div className="grid gap-2 border-b border-border p-3 md:grid-cols-[1fr_150px_150px_150px_150px] md:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search titles, content, topics, tags…"
              aria-label="Search knowledge"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>
          <Select value={type} onChange={(event) => setType(event.target.value)} aria-label="Filter by type">
            {types.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Select value={projectId} onChange={(event) => setProjectId(event.target.value)} aria-label="Filter by project">
            <option value="all">All projects</option>
            {(projectsQuery.data ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </Select>
          <Select value={source} onChange={(event) => setSource(event.target.value)} aria-label="Filter by source">
            <option value="all">All sources</option>
            <option value="github">GitHub</option>
            <option value="drive">Google Drive</option>
            <option value="sheets">Google Sheets</option>
            <option value="n8n">n8n</option>
            <option value="manual">Manual</option>
            <option value="agent">Agent record</option>
          </Select>
          <Select value={agent} onChange={(event) => setAgent(event.target.value)} aria-label="Filter by owner">
            <option value="all">All owners</option>
            {owners.map((owner) => (
              <option key={owner} value={owner}>
                {owner}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-2 border-b border-border p-3 md:grid-cols-[150px_150px_150px_1fr_auto] md:items-center">
          <Select value={topic} onChange={(event) => setTopic(event.target.value)} aria-label="Filter by topic">
            <option value="all">All topics</option>
            {topics.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
          <label className="text-[11px] text-muted">
            From
            <input
              type="date"
              value={dateFrom}
              onChange={(event) => setDateFrom(event.target.value)}
              aria-label="Updated from"
              className="mt-0.5 h-8 w-full rounded-lg border border-border bg-surface px-2 text-xs"
            />
          </label>
          <label className="text-[11px] text-muted">
            To
            <input
              type="date"
              value={dateTo}
              onChange={(event) => setDateTo(event.target.value)}
              aria-label="Updated to"
              className="mt-0.5 h-8 w-full rounded-lg border border-border bg-surface px-2 text-xs"
            />
          </label>
          <p className="text-[11px] text-muted">{loading ? 'Searching…' : `${data?.length ?? 0} item(s) match the filters.`}</p>
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>

        {loading ? (
          <LoadingState rows={5} label="Searching knowledge" />
        ) : error || !data ? (
          <div className="p-4">
            <ErrorState title="Knowledge could not load" description={error ?? 'The knowledge service returned no data.'} onRetry={refresh} onReset={() => window.location.reload()} />
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-4 w-4" />}
            title="No knowledge items match"
            description="Try a broader search term or clear the filters."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {data.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDetailId(item.id)}
                className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-surface-2/50"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{item.type}</Badge>
                  <span className="text-sm font-medium text-text">{item.title}</span>
                  <Badge tone={item.freshnessMinutes <= 120 ? 'success' : item.freshnessMinutes <= 60 * 24 ? 'warn' : 'neutral'} dot>
                    {item.freshnessMinutes <= 120 ? 'Fresh' : item.freshnessMinutes <= 60 * 24 ? 'Recent' : 'Stale'}
                  </Badge>
                </div>
                <p className="line-clamp-2 text-[11px] leading-relaxed text-muted">{item.summary}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
                  <span>{sourceLabel(item.source)} · {item.sourceLabel}</span>
                  <span>{item.projectId ? (projectNames.get(item.projectId) ?? item.projectId) : 'Platform-wide'}</span>
                  <span>Owner {item.owner}</span>
                  <span>Updated {timeAgo(item.updatedAt)}</span>
                  <span>{item.linkedIds.length} linked record(s)</span>
                  <span>Topic {item.topic}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>

      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetailId(null)}
        title={detail?.title ?? 'Knowledge item'}
        description={detail ? `${detail.type} · ${sourceLabel(detail.source)}` : undefined}
        footer={
          detail ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => copyCitation(detail)}>
                <Copy className="h-3.5 w-3.5" aria-hidden />
                Copy citation
              </Button>
              {detail.url ? (
                <a href={detail.url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-text hover:bg-surface-2">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  Open source
                </a>
              ) : (
                <Button size="sm" variant="ghost" disabled title="This demo record has no external source URL.">
                  No external source
                </Button>
              )}
            </div>
          ) : null
        }
      >
        {detail ? (
          <div className="space-y-4">
            <p className="text-[12px] leading-relaxed text-text-2">{detail.content}</p>
            <dl className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-border p-2">
                <dt className="text-muted">Source</dt>
                <dd className="font-medium text-text">{sourceLabel(detail.source)} · {detail.sourceLabel}</dd>
              </div>
              <div className="rounded-lg border border-border p-2">
                <dt className="text-muted">Owner</dt>
                <dd className="font-medium text-text">{detail.owner}</dd>
              </div>
              <div className="rounded-lg border border-border p-2">
                <dt className="text-muted">Updated</dt>
                <dd className="font-medium text-text">{fullDate(detail.updatedAt)}</dd>
              </div>
              <div className="rounded-lg border border-border p-2">
                <dt className="text-muted">Freshness</dt>
                <dd className="font-medium text-text">
                  {detail.freshnessMinutes <= 120 ? 'Fresh' : detail.freshnessMinutes <= 60 * 24 ? 'Recent' : 'Stale'} · {Math.round(detail.freshnessMinutes / 60)}h
                </dd>
              </div>
              <div className="rounded-lg border border-border p-2">
                <dt className="text-muted">Project</dt>
                <dd className="font-medium text-text">{detail.projectId ? (projectNames.get(detail.projectId) ?? detail.projectId) : 'Platform-wide'}</dd>
              </div>
              <div className="rounded-lg border border-border p-2">
                <dt className="text-muted">Topic</dt>
                <dd className="font-medium text-text">{detail.topic}</dd>
              </div>
            </dl>
            <div>
              <p className="mb-1 text-xs font-semibold text-text">Linked records</p>
              <div className="flex flex-wrap gap-1.5">
                {detail.linkedIds.map((linkedId) => {
                  const task = taskById.get(linkedId);
                  const project = projectNames.get(linkedId);
                  return (
                    <button
                      key={linkedId}
                      type="button"
                      onClick={() => {
                        if (project) navigate(`/projects/${linkedId}`);
                        else if (task) navigate(`/projects/${task.projectId}?tab=tasks`);
                      }}
                      className="rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] text-text-2 hover:bg-surface-2"
                    >
                      {task?.title ?? project ?? linkedId}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-text">Tags</p>
              <div className="flex flex-wrap gap-1.5">
                {detail.tags.map((tag) => (
                  <Badge key={tag} tone="neutral">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
            <p className="rounded-lg bg-surface-2 p-2.5 text-[10px] text-muted">
              Knowledge records cite their source and freshness. Nothing here is retrieved from a live provider.
            </p>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
