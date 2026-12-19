import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { MobileNav } from './MobileNav';
import { MoreNav } from './MoreNav';
import { CommandPalette } from './CommandPalette';
import { useDemoPrefs } from '../../lib/demo';

export function AppLayout() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const prefs = useDemoPrefs();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen bg-bg">
      <Sidebar />
      <div className="lg:pl-60">
        <Topbar onOpenSearch={() => setPaletteOpen(true)} onOpenMore={() => setMoreOpen(true)} />

        {prefs.offline ? (
          <div className="no-print border-b border-warn/25 bg-warn-soft px-4 py-1.5 text-[11px] text-warn-fg">
            Offline · showing last-known demo data. Live connections are unavailable in this UI-only build.
          </div>
        ) : null}
        {prefs.stale && !prefs.offline ? (
          <div className="no-print border-b border-warn/25 bg-warn-soft px-4 py-1.5 text-[11px] text-warn-fg">
            Stale demo data · freshness expectations are not met. Treat values as last-known.
          </div>
        ) : null}
        {prefs.role === 'viewer' ? (
          <div className="no-print border-b border-info/25 bg-info-soft px-4 py-1.5 text-[11px] text-info-fg">
            Read-only demo role · actions that require Founder permission are disabled with an explanation.
          </div>
        ) : null}

        <main className="mx-auto max-w-[1500px] px-3 pb-24 pt-4 sm:px-6 lg:px-8 lg:pb-10">
          <Outlet />
        </main>
      </div>

      <MobileNav onOpenMore={() => setMoreOpen(true)} />
      <MoreNav open={moreOpen} onClose={() => setMoreOpen(false)} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
