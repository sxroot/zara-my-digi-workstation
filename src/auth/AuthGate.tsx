import { useEffect, useState, type ReactNode } from 'react';
import { Loader2, LockKeyhole, ShieldCheck } from 'lucide-react';
import { apiMode, hasSession, login, onAuthChange, probeApi, restoreSession, setMode } from '../services/remote';
import { Button } from '../components/ui/button';
import { Field, Input } from '../components/ui/form';

type Phase = 'probing' | 'login' | 'ready';

/**
 * Gate that keeps the existing UI intact:
 * - When the control plane is reachable, a session is required (Founder or
 *   the read-only reviewer). The plane enforces roles server-side.
 * - When it is not reachable (static preview, plane down), the app runs in
 *   local demo mode exactly as before — no fake login is presented.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('probing');
  const [nonce, setNonce] = useState(0);

  useEffect(
    () =>
      onAuthChange(() => {
        setNonce((value) => value + 1);
        // A successful sign-in from the login view transitions the gate.
        if (hasSession()) setPhase((current) => (current === 'login' ? 'ready' : current));
        else setPhase((current) => (current === 'ready' && apiMode() === 'remote' ? 'login' : current));
      }),
    [],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      const probe = await probeApi();
      if (!alive) return;
      if (probe === 'local') {
        setMode('local');
        setPhase('ready');
        return;
      }
      setMode('remote');
      const user = await restoreSession().catch(() => null);
      if (!alive) return;
      setPhase(user ? 'ready' : 'login');
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (phase === 'probing') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Connecting to the control plane…
        </div>
      </div>
    );
  }

  if (phase === 'login') {
    return <LoginView />;
  }

  // nonce keeps the tree in sync with auth changes.
  return (
    <div key={nonce} className="contents">
      {children}
    </div>
  );
}

function LoginView() {
  const [email, setEmail] = useState('founder@mydigi.example');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(email, password);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-md anim-pop">
        <div className="mb-5 flex items-center gap-2.5">
          <span
            aria-hidden
            className="grid h-9 w-9 place-items-center rounded-lg bg-accent font-display text-lg text-on-accent"
          >
            Z
          </span>
          <div className="leading-none">
            <div className="font-display text-lg text-text">Zara</div>
            <div className="text-xs text-muted">My Digi · control plane</div>
          </div>
        </div>

        <h1 className="text-lg font-semibold tracking-[-0.015em] text-text">Sign in</h1>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          The API is reachable, so a session is required. Roles are enforced server-side: the Founder
          can act, reviewers are read-only.
        </p>

        <form className="mt-4 space-y-3" onSubmit={submit}>
          <Field label="Email" htmlFor="login-email" required>
            <Input
              id="login-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
            />
          </Field>
          <Field label="Password" htmlFor="login-password" required error={error ?? undefined}>
            <Input
              id="login-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <Button type="submit" className="w-full" loading={submitting}>
            <LockKeyhole className="h-3.5 w-3.5" aria-hidden />
            Sign in
          </Button>
        </form>

        <div className="mt-4 rounded-lg border border-info/25 bg-info-soft/60 p-2.5 text-[11px] leading-relaxed text-info-fg">
          <p className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            Seeded demo credentials
          </p>
          <p className="mt-0.5">
            founder@mydigi.example · zara-demo-2026 (full control)
            <br />
            viewer@mydigi.example · zara-demo-2026 (read-only)
          </p>
          <p className="mt-1 opacity-80">
            Change them with ZMD_FOUNDER_PASSWORD / ZMD_VIEWER_PASSWORD in the environment before any
            real deployment.
          </p>
        </div>

        <p className="mt-3 text-[10px] text-muted">
          API mode: {apiMode()}. Sessions are HMAC-signed server tokens; passwords are scrypt-hashed.
        </p>
      </div>
    </div>
  );
}
