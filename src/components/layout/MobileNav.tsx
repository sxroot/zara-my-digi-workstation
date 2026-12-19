import { NavLink } from 'react-router-dom';
import { Command, FolderKanban, Inbox, Menu, ShieldCheck } from 'lucide-react';
import { cx } from '../../lib/utils';

const items = [
  { to: '/', label: 'Command', icon: Command },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/inbox', label: 'Inbox', icon: Inbox },
  { to: '/approvals', label: 'Approvals', icon: ShieldCheck },
];

export function MobileNav({ onOpenMore }: { onOpenMore: () => void }) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur lg:hidden"
    >
      <div className="grid grid-cols-5">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              cx(
                'flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium',
                isActive ? 'text-accent-fg' : 'text-muted',
              )
            }
          >
            {({ isActive }) => (
              <>
                <item.icon className={cx('h-4 w-4', isActive && 'text-accent-fg')} aria-hidden />
                <span>{item.label}</span>
                {isActive ? <span className="h-0.5 w-4 rounded-full bg-accent" aria-hidden /> : null}
              </>
            )}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={onOpenMore}
          aria-label="More navigation and demo controls"
          className="flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-muted"
        >
          <Menu className="h-4 w-4" aria-hidden />
          <span>More</span>
        </button>
      </div>
    </nav>
  );
}
