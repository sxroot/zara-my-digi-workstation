import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { Command, Search, Bell, Menu } from 'lucide-react';
import { Kbd, Avatar } from '../ui/data';
import { IconButton } from '../ui/button';
import { StatusDot } from '../ui/badge';
import { ThemeToggle } from './ThemeToggle';
import { findNavItem } from './navigation';
import { timeAgo } from '../../lib/utils';
import { useDemoQuery } from '../../services/useDemoQuery';
import { api } from '../../services';

export function Topbar({ onOpenSearch, onOpenMore }: { onOpenSearch: () => void; onOpenMore: () => void }) {
  const location = useLocation();
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const { data } = useDemoQuery(() => api.dashboard.get(), []);

  useEffect(() => {
    setBellOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!bellOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!bellRef.current?.contains(event.target as Node)) setBellOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [bellOpen]);

  const section = findNavItem(location.pathname)?.label ?? 'Command Center';
  const events = data?.recentEvents ?? [];

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-bg/90 px-3 backdrop-blur sm:px-4 no-print">
      <IconButton label="Open navigation" onClick={onOpenMore} className="lg:hidden">
        <Menu className="h-4 w-4" aria-hidden />
      </IconButton>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] text-muted">Zara My Digi</p>
        <p className="truncate text-sm font-medium text-text">{section}</p>
      </div>

      <button
        type="button"
        onClick={onOpenSearch}
        className="hidden h-9 w-[300px] items-center gap-2 rounded-lg border border-border bg-surface px-2.5 text-left text-sm text-muted shadow-sm transition-colors hover:border-border-strong md:flex"
      >
        <Search className="h-3.5 w-3.5" aria-hidden />
        <span className="flex-1">Search projects, agents, approvals…</span>
        <Kbd>⌘K</Kbd>
      </button>
      <IconButton label="Open search" onClick={onOpenSearch} className="md:hidden">
        <Search className="h-4 w-4" aria-hidden />
      </IconButton>

      <IconButton label="Open command palette (⌘K)" onClick={onOpenSearch} className="hidden sm:inline-flex">
        <Command className="h-4 w-4" aria-hidden />
      </IconButton>

      <ThemeToggle />

      <div className="relative" ref={bellRef}>
        <IconButton
          label="Notifications"
          onClick={() => setBellOpen((open) => !open)}
          aria-expanded={bellOpen}
          aria-haspopup="true"
        >
          <Bell className="h-4 w-4" aria-hidden />
          {events.some((event) => event.severity === 'critical') ? (
            <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-danger" aria-hidden />
          ) : null}
        </IconButton>
        {bellOpen ? (
          <div className="absolute right-0 mt-2 w-[min(92vw,360px)] overflow-hidden rounded-xl border border-border bg-surface shadow-md">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <p className="text-sm font-semibold text-text">Notifications</p>
              <Link
                to="/inbox?tab=notifications"
                onClick={() => setBellOpen(false)}
                className="text-xs font-medium text-accent-fg hover:underline"
              >
                Open inbox
              </Link>
            </div>
            <div className="max-h-80 overflow-y-auto p-1">
              {events.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-muted">No events in the local feed.</p>
              ) : (
                events.slice(0, 6).map((event) => (
                  <div key={event.id} className="flex items-start gap-2 rounded-lg px-2 py-2 hover:bg-surface-2">
                    <StatusDot status={event.severity} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-text">{event.title}</p>
                      <p className="text-[11px] text-muted">
                        {timeAgo(event.at)} · {event.actor}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}
      </div>

      <Avatar name="Founder" showStatus />
    </header>
  );
}
