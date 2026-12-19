import { Moon, Sun } from 'lucide-react';
import { IconButton } from '../ui/button';
import { useDemoPrefs, demo } from '../../lib/demo';

export function ThemeToggle({ className }: { className?: string }) {
  const prefs = useDemoPrefs();
  const dark = prefs.theme === 'dark';
  return (
    <IconButton
      label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => demo.setTheme(dark ? 'light' : 'dark')}
      className={className}
    >
      {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
    </IconButton>
  );
}
