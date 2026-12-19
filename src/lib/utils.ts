export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function plural(count: number, singular: string, pluralForm?: string): string {
  return `${count} ${count === 1 ? singular : pluralForm ?? `${singular}s`}`;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

/* ------------------------------------------------------------------ dates */

/** Fixed demo clock so the UI stays deterministic and freshness is stable. */
export const DEMO_NOW = Date.parse('2026-12-12T09:30:00Z');

export function iso(minutesAgo: number): string {
  return new Date(DEMO_NOW - minutesAgo * 60_000).toISOString();
}

export function isoAt(dateMs: number): string {
  return new Date(dateMs).toISOString();
}

export function minutesUntil(isoString: string): number {
  return Math.round((new Date(isoString).getTime() - DEMO_NOW) / 60_000);
}

export function timeAgo(isoString: string, now = DEMO_NOW): string {
  const diff = Math.max(0, now - new Date(isoString).getTime());
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function fullDate(isoString: string, opts: Intl.DateTimeFormatOptions = {}): string {
  return new Date(isoString).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...opts,
  });
}

export function shortDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function todayIso(): string {
  return new Date(DEMO_NOW).toISOString().slice(0, 10);
}

export function addDays(isoString: string, days: number): string {
  const d = new Date(isoString);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

/* ------------------------------------------------------------------ format */

export function percent(value: number): string {
  return `${Math.round(value)}%`;
}

export function scoreLabel(score: number): string {
  if (score >= 85) return 'Strong';
  if (score >= 70) return 'Stable';
  if (score >= 50) return 'Watch';
  return 'At risk';
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function truncate(value: string, max = 96): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function download(filename: string, content: string, type = 'application/json'): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function safeJsonParse<T>(input: string): { ok: true; value: T } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(input) as T };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid JSON' };
  }
}

/* ------------------------------------------------------------------ masks */

/** Never render a secret value; show only a stable reference. */
export function maskReference(ref: string): string {
  if (!ref) return 'Not set';
  if (ref.length <= 12) return '••••••';
  return `${ref.slice(0, 4)}•••${ref.slice(-2)}`;
}

export function containsSecretLikeValue(value: string): boolean {
  return /(api[_-]?key|secret|token|password|passwd|credential)/i.test(value);
}
