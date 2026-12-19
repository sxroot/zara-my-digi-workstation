import type { Response } from 'express';

const updated = () => new Date().toISOString();

/** Success envelope consumed by the UI: { data, meta }. */
export function ok(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ data, meta: { stale: false, source: 'api', updatedAt: updated() } });
}

export { updated };
