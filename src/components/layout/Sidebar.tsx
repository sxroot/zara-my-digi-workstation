import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { navGroups as NavGroups, type NavGroup } from './navigation';
import { apiMode, onAuthChange } from '../../services/remote';
import { Avatar } from '../ui/data';
import { ThemeToggle } from './ThemeToggle';
import { cx } from '../../lib/utils';

function SidebarGroup({ group }: { group: NavGroup }) {
  return (
    <div className="mb-4">
      <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.13em] text-muted">{group.label}</p>
      <ul className="space-y-0.5">
        {group.items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors',
                  isActive ? 'bg-accent-soft font-medium text-accent-fg' : 'text-text-2 hover:bg-surface-2 hover:text-text',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    className={cx('h-4 w-4 shrink-0', isActive ? 'text-accent-fg' : 'text-muted')}
                    aria-hidden
                  />
                  <span className="truncate">{item.label}</span>
                  {isActive ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" aria-hidden /> : null}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Sidebar() {
  const [mode, setMode] = useState(apiMode());
  useEffect(() => onAuthChange(() => setMode(apiMode())), []);
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-surface lg:flex">
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
        <span
          aria-hidden
          className="grid h-7 w-7 place-items-center rounded-lg bg-accent font-display text-base leading-none text-on-accent"
        >
          Z
        </span>
        <div className="leading-none">
          <div className="font-display text-[15px] text-text">Zara</div>
          <div className="text-[11px] text-muted">My Digi</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3">
        {NavGroups.map((group) => (
          <SidebarGroup key={group.label} group={group} />
        ))}
      </div>

      <div className="space-y-2 border-t border-border p-3">
        <div className="flex items-center gap-2 rounded-lg bg-surface-2 px-2.5 py-2">
          <span
            className={cx('h-1.5 w-1.5 shrink-0 rounded-full', mode === 'remote' ? 'bg-success' : 'bg-warn')}
            aria-hidden
          />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-text-2">
              {mode === 'remote' ? 'Control plane' : 'Mock data'}
            </p>
            <p className="text-[10px] text-muted">
              {mode === 'remote' ? 'Connected · API synced' : 'Local demo · not synced'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5">
          <Avatar name="Founder" showStatus />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-text">Founder</p>
            <p className="truncate text-[10px] text-muted">Founder role · local session</p>
          </div>
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}
