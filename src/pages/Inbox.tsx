import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Inbox as InboxIcon,
  Search,
  MessageSquare,
  Users,
  GitPullRequestArrow,
  AlertTriangle,
  Bell,
  Plus,
  CheckCheck,
  Reply,
} from 'lucide-react';
import { PageHeader, Avatar } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState, Banner } from '../components/ui/feedback';
import { Modal, Drawer } from '../components/ui/overlays';
import { Field, Input, Select, Textarea } from '../components/ui/form';
import { Tabs } from '../components/ui/tabs';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo, fullDate } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import { useDemoPrefs } from '../lib/demo';
import type { Message } from '../types';

const tabs = [
  { value: 'all', label: 'All', icon: <InboxIcon className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'messages', label: 'Messages', icon: <MessageSquare className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'rooms', label: 'Guest rooms', icon: <Users className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'handoffs', label: 'Handoffs', icon: <GitPullRequestArrow className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'blockers', label: 'Blockers', icon: <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'notifications', label: 'Notifications', icon: <Bell className="h-3.5 w-3.5" aria-hidden /> },
];

const categoryTone: Record<string, 'accent' | 'warn' | 'info' | 'danger' | 'neutral'> = {
  message: 'accent',
  handoff: 'info',
  blocker: 'danger',
  notification: 'warn',
  guest_room: 'neutral',
};

export function Inbox() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const prefs = useDemoPrefs();
  const tab = searchParams.get('tab') ?? 'all';

  const [query, setQuery] = useState('');
  const [projectId, setProjectId] = useState('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [openMessageId, setOpenMessageId] = useState<string | null>(null);
  const [openRoomId, setOpenRoomId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const [compose, setCompose] = useState({ roomId: '', recipientId: '', subject: '', body: '', category: 'message' });
  const [composeErrors, setComposeErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const projectsQuery = useDemoQuery(() => api.projects.list(), []);
  const agentsQuery = useDemoQuery(() => api.agents.list(), []);
  const roomsQuery = useDemoQuery(() => api.rooms.list(), []);
  const handoffsQuery = useDemoQuery(() => api.handoffs.list(), []);
  const blockersQuery = useDemoQuery(() => api.blockers.list(), []);
  const messagesQuery = useDemoQuery(
    () =>
      api.messages.list({
        tab: tab === 'rooms' ? 'all' : (tab as 'all' | 'messages' | 'handoffs' | 'blockers' | 'notifications'),
        q: query,
        projectId: projectId === 'all' ? undefined : projectId,
        unreadOnly,
      }),
    [tab, query, projectId, unreadOnly],
  );

  const loading =
    messagesQuery.loading || roomsQuery.loading || handoffsQuery.loading || blockersQuery.loading || projectsQuery.loading || agentsQuery.loading;
  const error =
    messagesQuery.error ?? roomsQuery.error ?? handoffsQuery.error ?? blockersQuery.error ?? projectsQuery.error ?? agentsQuery.error;

  const projectNames = useMemo(
    () => new Map((projectsQuery.data ?? []).map((project) => [project.id, project.name])),
    [projectsQuery.data],
  );
  const agentById = useMemo(() => new Map((agentsQuery.data ?? []).map((agent) => [agent.id, agent])), [agentsQuery.data]);
  const rooms = roomsQuery.data ?? [];
  const openRoom = rooms.find((room) => room.id === openRoomId);
  const roomMessages = useMemo(
    () => ((messagesQuery.data ?? []) as Message[]).filter((message) => message.roomId === openRoomId),
    [messagesQuery.data, openRoomId],
  );
  const openMessage = ((messagesQuery.data ?? []) as Message[]).find((message) => message.id === openMessageId);

  useEffect(() => {
    setOpenMessageId(null);
    setOpenRoomId(null);
  }, [tab]);

  if (loading) return <LoadingState label="Loading inbox" rows={6} />;
  if (error) {
    return <ErrorState title="Inbox could not load" description={error} onRetry={() => window.location.reload()} onReset={() => window.location.reload()} />;
  }

  const messages = (messagesQuery.data ?? []) as Message[];
  const handoffs = handoffsQuery.data ?? [];
  const blockers = blockersQuery.data ?? [];
  const unreadCount = messages.filter((message) => !message.read).length;

  const refreshAll = () => {
    messagesQuery.refresh();
    roomsQuery.refresh();
    blockersQuery.refresh();
  };

  const setTab = (value: string) => {
    setSearchParams(value === 'all' ? {} : { tab: value }, { replace: true });
  };

  const openMessageDetail = async (message: Message) => {
    setOpenMessageId(message.id);
    setReplyText('');
    if (!message.read) {
      await api.messages.markRead(message.id);
      refreshAll();
    }
  };

  const acknowledge = async (message: Message) => {
    try {
      await api.messages.acknowledge(message.id);
      toast({ title: 'Acknowledged (local)', description: message.subject, variant: 'success' });
      refreshAll();
    } catch (caught) {
      toast({ title: 'Could not acknowledge', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const sendReply = async (message: Message) => {
    if (replyText.trim().length < 2) {
      toast({ title: 'Write a reply first', description: 'A short reply is required.', variant: 'warning' });
      return;
    }
    try {
      await api.messages.reply(message.id, replyText);
      toast({ title: 'Reply saved locally', description: `Your reply to ${message.senderName} stays in the demo store.`, variant: 'success' });
      setReplyText('');
      setOpenMessageId(null);
      refreshAll();
    } catch (caught) {
      toast({ title: 'Reply failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const markRoomRead = async () => {
    if (!openRoomId) return;
    const count = await api.messages.markThreadRead(openRoomId);
    toast({ title: 'Guest room marked read (local)', description: `${count} message(s) updated.`, variant: 'success' });
    refreshAll();
  };

  const resolveBlocker = async (blockerId: string, title: string) => {
    try {
      await api.blockers.resolve(blockerId);
      toast({ title: 'Blocker resolved (local)', description: title, variant: 'success' });
      refreshAll();
    } catch (caught) {
      toast({ title: 'Could not resolve', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const submitCompose = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!compose.roomId) nextErrors.roomId = 'Choose a guest room.';
    if (!compose.recipientId) nextErrors.recipientId = 'Choose a recipient.';
    if (compose.subject.trim().length < 3) nextErrors.subject = 'Add a subject.';
    if (compose.body.trim().length < 5) nextErrors.body = 'Write the message body.';
    setComposeErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      const recipient = agentById.get(compose.recipientId);
      await api.messages.create({
        roomId: compose.roomId,
        recipientId: compose.recipientId,
        recipientName: recipient?.name ?? compose.recipientId,
        subject: compose.subject,
        body: compose.body,
        category: compose.category as Message['category'],
        projectId: rooms.find((room) => room.id === compose.roomId)?.projectId,
      });
      toast({ title: 'Mock message created', description: 'The message exists in the demo store only. No delivery occurred.', variant: 'success' });
      setComposeOpen(false);
      setCompose({ roomId: '', recipientId: '', subject: '', body: '', category: 'message' });
      setComposeErrors({});
      refreshAll();
    } catch (caught) {
      toast({ title: 'Could not create message', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Work · Communication"
        title="Inbox"
        description="Guest rooms, messages, handoffs, blockers, and notifications. Messages coordinate work — they are not task assignments."
        actions={
          <Button
            onClick={() => {
              setCompose({ roomId: rooms[0]?.id ?? '', recipientId: '', subject: '', body: '', category: 'message' });
              setComposeErrors({});
              setComposeOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New message
          </Button>
        }
      />

      <Banner variant="info" title="Messages are not task assignments" className="mb-4">
        Sending a message records communication only. Work assignment happens through the Manager Hub and, for gated
        actions, the Approval Center.
      </Banner>

      <Tabs
        value={tab}
        onChange={setTab}
        ariaLabel="Inbox sections"
        items={tabs.map((item) => ({
          ...item,
          badge: item.value === 'all' ? unreadCount : undefined,
        }))}
      />

      <Card className="mt-4">
        <div className="grid gap-2 border-b border-border p-3 md:grid-cols-[1fr_190px_auto_auto] md:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search senders, subjects, bodies…"
              aria-label="Search inbox"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>
          <Select value={projectId} onChange={(event) => setProjectId(event.target.value)} aria-label="Filter by project">
            <option value="all">All projects</option>
            {(projectsQuery.data ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </Select>
          <button
            type="button"
            onClick={() => setUnreadOnly((value) => !value)}
            aria-pressed={unreadOnly}
            className={`h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
              unreadOnly ? 'border-accent bg-accent-soft text-accent-fg' : 'border-border bg-surface text-text-2 hover:bg-surface-2'
            }`}
          >
            Unread only
          </button>
          <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setProjectId('all'); setUnreadOnly(false); }}>
            Clear filters
          </Button>
        </div>

        <div className="border-b border-border px-4 py-2 text-[11px] text-muted">
          {tab === 'rooms'
            ? `${rooms.length} guest room(s)`
            : tab === 'handoffs'
              ? `${handoffs.length} handoff(s)`
              : tab === 'blockers'
                ? `${blockers.filter((blocker) => blocker.status === 'open').length} open blocker(s)`
                : `${messages.length} item(s) · ${unreadCount} unread`}
        </div>

        {tab === 'rooms' ? (
          rooms.length === 0 ? (
            <EmptyState title="No guest rooms" description="Rooms appear when project communication starts." />
          ) : (
            <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
              {rooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setOpenRoomId(room.id)}
                  className="rounded-xl border border-border bg-surface p-3 text-left shadow-sm transition-colors hover:border-border-strong hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-text">{room.name}</p>
                    {room.unreadCount > 0 ? <Badge tone="warn">{room.unreadCount} unread</Badge> : <Badge tone="success" dot>Read</Badge>}
                  </div>
                  <p className="mt-1 text-[11px] text-muted">{room.purpose}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
                    <span>{projectNames.get(room.projectId) ?? room.projectId}</span>
                    <span>{room.messageCount} message(s)</span>
                    <span>Last {timeAgo(room.lastMessageAt)}</span>
                  </div>
                  <div className="mt-2 flex -space-x-1.5">
                    {room.participants.slice(0, 5).map((participantId) => (
                      <Avatar key={participantId} name={agentById.get(participantId)?.name ?? participantId} />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )
        ) : tab === 'handoffs' ? (
          handoffs.length === 0 ? (
            <EmptyState title="No handoffs" description="Handoffs appear when agents pass work to each other." />
          ) : (
            <div className="divide-y divide-border">
              {handoffs.map((handoff) => (
                <div key={handoff.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={handoff.status === 'accepted' ? 'success' : handoff.status === 'closed' ? 'neutral' : 'warn'} dot>
                      {handoff.status}
                    </Badge>
                    <span className="text-xs font-medium text-text">
                      {agentById.get(handoff.fromAgentId)?.name ?? handoff.fromAgentId} →{' '}
                      {agentById.get(handoff.toAgentId)?.name ?? handoff.toAgentId}
                    </span>
                    <span className="text-[10px] text-muted">· {timeAgo(handoff.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">{handoff.summary}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-muted">{projectNames.get(handoff.projectId) ?? handoff.projectId}</span>
                    {handoff.artifacts.map((artifact) => (
                      <Badge key={artifact} tone="neutral">
                        <span className="font-mono">{artifact}</span>
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : tab === 'blockers' ? (
          blockers.length === 0 ? (
            <EmptyState title="No blockers recorded" />
          ) : (
            <div className="divide-y divide-border">
              {blockers.map((blocker) => (
                <div key={blocker.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={blocker.severity === 'critical' ? 'danger' : blocker.severity === 'high' ? 'warn' : 'neutral'} dot>
                      {blocker.severity}
                    </Badge>
                    <Badge tone={blocker.status === 'open' ? 'warn' : 'success'} dot>
                      {blocker.status}
                    </Badge>
                    <span className="text-xs font-medium text-text">{blocker.title}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">{blocker.detail}</p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
                      <span>{projectNames.get(blocker.projectId) ?? blocker.projectId}</span>
                      <span>Raised by {agentById.get(blocker.raisedBy)?.name ?? blocker.raisedBy}</span>
                      <span>{timeAgo(blocker.createdAt)}</span>
                    </div>
                    {blocker.status === 'open' ? (
                      <Button size="sm" variant="secondary" disabled={prefs.role === 'viewer'} onClick={() => resolveBlocker(blocker.id, blocker.title)}>
                        Resolve (local)
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<InboxIcon className="h-4 w-4" />}
            title="Nothing here"
            description="Try another tab or clear the filters."
            action={
              <Button variant="secondary" size="sm" onClick={() => { setQuery(''); setProjectId('all'); setUnreadOnly(false); }}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {messages.map((message) => (
              <button
                key={message.id}
                type="button"
                onClick={() => void openMessageDetail(message)}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2/50 ${message.read ? '' : 'bg-accent-soft/20'}`}
              >
                <Avatar name={message.senderName} showStatus status={agentById.get(message.senderId)?.status} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!message.read ? <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-label="Unread" /> : null}
                    <span className="text-sm font-medium text-text">{message.subject}</span>
                    <Badge tone={categoryTone[message.category] ?? 'neutral'}>{message.category.replace(/_/g, ' ')}</Badge>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">{message.body}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
                    <span>
                      {message.senderName} → {message.recipientName}
                    </span>
                    {message.projectId ? <span>{projectNames.get(message.projectId) ?? message.projectId}</span> : null}
                    <span>{timeAgo(message.createdAt)}</span>
                    {message.evidenceIds.length > 0 ? <span>{message.evidenceIds.length} evidence</span> : null}
                    {message.acknowledged ? <span className="text-success-fg">Acknowledged</span> : null}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>

      <Drawer
        open={Boolean(openMessage)}
        onClose={() => setOpenMessageId(null)}
        title={openMessage?.subject ?? 'Message'}
        description={openMessage ? `${openMessage.senderName} → ${openMessage.recipientName} · ${fullDate(openMessage.createdAt)}` : undefined}
        footer={
          openMessage ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {!openMessage.acknowledged ? (
                  <Button size="sm" variant="secondary" onClick={() => acknowledge(openMessage)}>
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden />
                    Acknowledge
                  </Button>
                ) : (
                  <Badge tone="success" dot>
                    Acknowledged
                  </Badge>
                )}
                <span className="text-[10px] text-muted">Local demo actions. Nothing is delivered externally.</span>
              </div>
              <div className="space-y-1.5">
                <Textarea
                  rows={2}
                  value={replyText}
                  onChange={(event) => setReplyText(event.target.value)}
                  placeholder={`Reply to ${openMessage.senderName}…`}
                  aria-label="Reply"
                />
                <Button size="sm" onClick={() => sendReply(openMessage)}>
                  <Reply className="h-3.5 w-3.5" aria-hidden />
                  Send reply (local)
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {openMessage ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={categoryTone[openMessage.category] ?? 'neutral'}>{openMessage.category.replace(/_/g, ' ')}</Badge>
              {openMessage.projectId ? <Badge tone="neutral">{projectNames.get(openMessage.projectId) ?? openMessage.projectId}</Badge> : null}
              {openMessage.isAssignment ? <Badge tone="warn">Assignment</Badge> : null}
            </div>
            <p className="text-[12px] leading-relaxed text-text-2">{openMessage.body}</p>
            {openMessage.evidenceIds.length > 0 ? (
              <div>
                <p className="mb-1 text-xs font-semibold text-text">Evidence</p>
                <div className="flex flex-wrap gap-1.5">
                  {openMessage.evidenceIds.map((evidenceId) => (
                    <Badge key={evidenceId} tone="accent">
                      <span className="font-mono">{evidenceId}</span>
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="rounded-lg bg-surface-2 p-2.5 text-[10px] text-muted">
              Replies and acknowledgements are stored locally. No channel, agent, or provider is contacted.
            </p>
          </div>
        ) : null}
      </Drawer>

      <Drawer
        open={Boolean(openRoom)}
        onClose={() => setOpenRoomId(null)}
        title={openRoom?.name ?? 'Guest room'}
        description={openRoom?.purpose}
        footer={
          openRoom ? (
            <Button size="sm" variant="secondary" onClick={markRoomRead}>
              <CheckCheck className="h-3.5 w-3.5" aria-hidden />
              Mark all read (local)
            </Button>
          ) : null
        }
      >
        {openRoom ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
              <span>{projectNames.get(openRoom.projectId) ?? openRoom.projectId}</span>
              <span>{roomMessages.length} message(s)</span>
              <span>Participants: {openRoom.participants.map((id) => agentById.get(id)?.name ?? id).join(', ')}</span>
            </div>
            {roomMessages.length === 0 ? (
              <EmptyState compact title="No messages in this room" description="Create a message to start the thread." />
            ) : (
              <ul className="space-y-2">
                {roomMessages.map((message) => (
                  <li key={message.id} className={`rounded-lg border border-border p-2.5 ${message.read ? '' : 'bg-accent-soft/20'}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!message.read ? <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-label="Unread" /> : null}
                      <span className="text-[11px] font-medium text-text">{message.subject}</span>
                      <span className="text-[10px] text-muted">{timeAgo(message.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">{message.body}</p>
                    <p className="mt-1 text-[10px] text-muted">
                      {message.senderName} → {message.recipientName}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="New mock message"
        description="Creates a message in the local demo store. Nothing is delivered to a channel or provider."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setComposeOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={submitCompose} loading={submitting}>
              Create message
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={submitCompose}>
          <Field label="Guest room" error={composeErrors.roomId} required>
            <Select value={compose.roomId} onChange={(event) => setCompose({ ...compose, roomId: event.target.value })}>
              <option value="">Choose a room</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Recipient" error={composeErrors.recipientId} required>
            <Select value={compose.recipientId} onChange={(event) => setCompose({ ...compose, recipientId: event.target.value })}>
              <option value="">Choose a recipient</option>
              {(agentsQuery.data ?? []).map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name} · {agent.role}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Category">
            <Select value={compose.category} onChange={(event) => setCompose({ ...compose, category: event.target.value })}>
              <option value="message">Message</option>
              <option value="handoff">Handoff</option>
              <option value="blocker">Blocker</option>
              <option value="notification">Notification</option>
            </Select>
          </Field>
          <Field label="Subject" error={composeErrors.subject} required>
            <Input value={compose.subject} onChange={(event) => setCompose({ ...compose, subject: event.target.value })} />
          </Field>
          <Field label="Body" error={composeErrors.body} required>
            <Textarea value={compose.body} onChange={(event) => setCompose({ ...compose, body: event.target.value })} rows={4} />
          </Field>
          <p className="rounded-lg bg-surface-2 p-2.5 text-[10px] text-muted">
            This message is not a task assignment and is not dispatched to any agent host.
          </p>
        </form>
      </Modal>
    </div>
  );
}
