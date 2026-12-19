import { useNavigate } from 'react-router-dom';
import { Modal } from '../ui/overlays';
import { Button } from '../ui/button';
import { navGroups } from './navigation';
import { demo, useDemoPrefs, version } from '../../lib/demo';
import { store } from '../../store';
import { cx } from '../../lib/utils';

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-xs font-medium text-text">{label}</p>
        <p className="text-[11px] text-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-accent' : 'bg-surface-3 border border-border',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-4 w-4 rounded-full bg-surface shadow-sm transition-transform',
            checked ? 'translate-x-4' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  );
}

export function MoreNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const prefs = useDemoPrefs();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="More"
      description="Navigate the platform and change the local demo simulation."
      size="md"
      footer={
        <Button variant="secondary" onClick={onClose} className="w-full">
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.13em] text-muted">{group.label}</p>
            <div className="grid grid-cols-2 gap-1">
              {group.items.map((item) => (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => {
                    navigate(item.to);
                    onClose();
                  }}
                  className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-left text-sm text-text-2 transition-colors hover:bg-surface-2"
                >
                  <item.icon className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        ))}

        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-muted">Demo simulation</p>
          <ToggleRow
            label="Offline mode"
            description="Show last-known data with a stale marker"
            checked={prefs.offline}
            onChange={demo.setOffline}
          />
          <ToggleRow
            label="Stale data"
            description="Label every value as last-known"
            checked={prefs.stale}
            onChange={demo.setStale}
          />
          <ToggleRow
            label="Simulate API error"
            description="Make service calls fail"
            checked={prefs.simulateError}
            onChange={demo.setSimulateError}
          />
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs font-medium text-text">Demo role</span>
            <div className="flex gap-1">
              {(['founder', 'viewer'] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => demo.setRole(role)}
                  aria-pressed={prefs.role === role}
                  className={cx(
                    'rounded-md border px-2 py-1 text-[11px] font-medium capitalize',
                    prefs.role === role
                      ? 'border-accent bg-accent-soft text-accent-fg'
                      : 'border-border bg-surface text-text-2',
                  )}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              demo.reset();
              store.reset();
              version.bump();
              window.location.reload();
            }}
            className="w-full"
          >
            Reset all local demo data
          </Button>
        </div>
      </div>
    </Modal>
  );
}
