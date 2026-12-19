export interface ApiMeta {
  /** true when the UI is showing last-known data because of offline/stale mode */
  stale: boolean;
  /** always 'mock' in this UI-only build; a live adapter would report its source */
  source: 'mock';
  updatedAt: string;
}

export interface ApiResult<T> {
  data: T;
  meta: ApiMeta;
}
