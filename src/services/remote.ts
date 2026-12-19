/**
 * Control-plane API client.
 *
 * The UI always talks to this gateway. When the control plane is reachable the
 * gateway performs real HTTP calls; when it is not (static preview, offline,
 * plane down) the original local adapter takes over so the interface keeps
 * working and its offline/stale states stay honest.
 */
import { version } from '../lib/demo';
export { version };
import type { ApiResult } from './types';
export type { ApiResult };

const TOKEN_KEY = 'zmd.api.token';
const MODE_KEY = 'zmd.api.mode';

export type ApiMode = 'remote' | 'local';

const BASE: string =
  (import.meta.env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'founder' | 'viewer';
}

let mode: ApiMode = ((): ApiMode => {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    return stored === 'remote' ? 'remote' : 'local';
  } catch {
    return 'local';
  }
})();

let token: string | null = (() => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
})();

let session: SessionUser | null = null;
const authListeners = new Set<() => void>();

const notifyAuth = () => authListeners.forEach((listener) => listener());

export const apiMode = (): ApiMode => mode;
export const sessionUser = (): SessionUser | null => session;
export const hasSession = (): boolean => Boolean(token && session);
export const apiBaseUrl = (): string => BASE;

export function onAuthChange(listener: () => void): () => void {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

export function setMode(next: ApiMode): void {
  mode = next;
  try {
    localStorage.setItem(MODE_KEY, next);
  } catch {
    /* ignore */
  }
}

function setToken(next: string | null): void {
  token = next;
  try {
    if (next) localStorage.setItem(TOKEN_KEY, next);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export function setSessionUser(user: SessionUser | null, authToken?: string): void {
  session = user;
  if (authToken !== undefined) setToken(authToken);
  setMode('remote');
  notifyAuth();
  // Every mounted query must refetch through the (now-remote) gateway so no
  // screen mixes local fallback data with API data.
  version.bump();
}

export function clearSession(): void {
  session = null;
  setToken(null);
  notifyAuth();
  version.bump();
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ApiUnavailableError extends Error {}

export async function probeApi(): Promise<ApiMode> {
  try {
    const response = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(3500) });
    if (!response.ok) throw new Error('unhealthy');
    setMode('remote');
    return 'remote';
  } catch {
    setMode('local');
    return 'local';
  }
}

/** Validates a stored token; returns the session user or null. */
export async function restoreSession(): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const result = await apiRequest<{ id: string; email: string; name: string; role: 'founder' | 'viewer' }>(
      'GET',
      '/auth/me',
    );
    session = result.data;
    notifyAuth();
    return session;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      clearSession();
      return null;
    }
    throw error;
  }
}

export async function login(email: string, password: string): Promise<SessionUser> {
  const result = await apiRequest<{ token: string; user: SessionUser }>('POST', '/auth/login', { email, password });
  setSessionUser(result.data.user, result.data.token);
  return result.data.user;
}

export async function logout(): Promise<void> {
  try {
    await fetch(`${BASE}/api/auth/logout`, {
      method: 'POST',
      headers: token ? { authorization: `Bearer ${token}` } : undefined,
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    /* stateless token; discarding locally is enough */
  }
  clearSession();
}

export async function apiRequest<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  if (mode !== 'remote') throw new ApiUnavailableError('Control plane mode is local.');
  const headers: Record<string, string> = { accept: 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(`${BASE}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(9000),
    });
  } catch {
    throw new ApiUnavailableError('Control plane unreachable.');
  }
  if (response.status === 401) {
    clearSession();
    throw new ApiError(401, 'unauthorized', 'A valid session is required.');
  }
  const payload = (await response.json().catch(() => null)) as ApiResult<T> | { error?: { code?: string; message?: string } } | null;
  if (!response.ok) {
    const details = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(response.status, details?.code ?? 'request_failed', details?.message ?? 'The request failed.');
  }
  return payload as ApiResult<T>;
}

export interface ApiCall {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  /** Mutations refresh the UI query bus after a successful API call. */
  mutating?: boolean;
  /** Shape server payloads that differ from the local model. */
  select?: (data: unknown) => unknown;
}

/**
 * Execute a call against the control plane, falling back to the local adapter
 * when the plane is unreachable. Mutations refresh the UI query bus on success.
 */
export async function remote<T>(
  call: ApiCall | null,
  fallback: () => Promise<ApiResult<T>>,
  options: { mutating?: boolean } = {},
): Promise<ApiResult<T>> {
  if (!call) return fallback();
  if (apiMode() !== 'remote') return fallback();
  try {
    const result = await apiRequest<T>(call.method ?? 'GET', call.path, call.body);
    if (call.mutating || options.mutating) version.bump();
    if (call.select) {
      return { ...result, data: call.select(result.data) as T };
    }
    return result;
  } catch (error) {
    if (error instanceof ApiUnavailableError) return fallback();
    throw error;
  }
}

export function queryString(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '' && value !== 'all') search.set(key, String(value));
  });
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}
