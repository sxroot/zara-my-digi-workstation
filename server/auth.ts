/**
 * Essential authentication for the control plane.
 *
 * - Passwords are hashed with scrypt (per-user random salt); only the hash is
 *   ever stored. No secret material is returned by any endpoint.
 * - Sessions are stateless HMAC-SHA256 tokens (12h expiry) signed with
 *   SESSION_SECRET. No third-party JWT dependency.
 * - Roles: 'founder' (full control) and 'viewer' (read-only). Every mutating
 *   route requires the founder role, mirroring the approval boundaries.
 */
import crypto from 'node:crypto';
import { DomainError } from './logic';

export interface ControlPlaneUser {
  id: string;
  email: string;
  name: string;
  role: 'founder' | 'viewer';
  passwordHash: string;
  passwordSalt: string;
}

const scrypt = (password: string, salt: string) =>
  crypto.scryptSync(password, salt, 64).toString('hex');

export function hashPassword(password: string, salt = crypto.randomBytes(16).toString('hex')) {
  return { passwordSalt: salt, passwordHash: scrypt(password, salt) };
}

export function verifyPassword(password: string, user: ControlPlaneUser): boolean {
  const candidate = scrypt(password, user.passwordSalt);
  const expected = user.passwordHash;
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(expected));
}

export function seedUsers(env: NodeJS.ProcessEnv): ControlPlaneUser[] {
  const founderPassword = env.ZMD_FOUNDER_PASSWORD ?? 'zara-demo-2026';
  const viewerPassword = env.ZMD_VIEWER_PASSWORD ?? founderPassword;
  const founder = hashPassword(founderPassword, env.ZMD_FOUNDER_SALT);
  const viewer = hashPassword(viewerPassword, env.ZMD_VIEWER_SALT);
  return [
    {
      id: 'usr_founder',
      email: env.ZMD_FOUNDER_EMAIL ?? 'founder@mydigi.example',
      name: 'Founder',
      role: 'founder',
      ...founder,
    },
    {
      id: 'usr_viewer',
      email: 'viewer@mydigi.example',
      name: 'Reviewer (read-only)',
      role: 'viewer',
      ...viewer,
    },
  ];
}

const b64url = (input: Buffer | string) =>
  Buffer.from(input).toString('base64url');

export interface SessionClaims {
  sub: string;
  email: string;
  role: 'founder' | 'viewer';
  iat: number;
  exp: number;
}

export function signSession(claims: Omit<SessionClaims, 'iat' | 'exp'>, secret: string, ttlMs = 12 * 3600_000): string {
  const payload: SessionClaims = { ...claims, iat: Date.now(), exp: Date.now() + ttlMs };
  const body = b64url(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${signature}`;
}

export function verifySession(token: string, secret: string): SessionClaims {
  const [body, signature] = token.split('.');
  if (!body || !signature) throw new DomainError(401, 'unauthorized', 'Malformed session token.');
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new DomainError(401, 'unauthorized', 'Session token signature is invalid.');
  }
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionClaims;
  if (claims.exp < Date.now()) throw new DomainError(401, 'token_expired', 'Session token has expired.');
  return claims;
}

export function sessionSecret(env: NodeJS.ProcessEnv): string {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  // Deterministic development fallback, loudly documented in .env.example.
  return crypto
    .createHash('sha256')
    .update(`zara-my-digi-dev-${env.ZMD_FOUNDER_EMAIL ?? 'founder@mydigi.example'}`)
    .digest('hex');
}

export interface AuthContext {
  userId: string;
  email: string;
  role: 'founder' | 'viewer';
  /** Display name used for audit entries and messages. */
  actor: string;
}

export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1] : null;
}
