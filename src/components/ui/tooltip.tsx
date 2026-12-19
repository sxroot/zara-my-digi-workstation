import type { ReactNode } from 'react';
import { cx } from '../../lib/utils';

/**
 * Lightweight CSS tooltip. Shown on hover and keyboard focus; never blocks
 * pointer events. Disabled controls explain why via the same tooltip.
 */
export function Tip({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <span className={cx('group relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-text px-2 py-1 text-[11px] font-medium text-bg shadow-md group-hover:block group-focus-within:block"
      >
        {label}
      </span>
    </span>
  );
}
