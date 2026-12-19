import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';

export function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="font-display text-6xl leading-none text-muted">404</p>
      <h1 className="mt-3 text-xl font-semibold text-text">This page is not part of the platform</h1>
      <p className="mt-1 text-sm text-muted">
        The link may be outdated, or the route may not exist in this UI-only build.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link to="/">
          <Button>Command Center</Button>
        </Link>
        <Link to="/projects">
          <Button variant="secondary">Projects</Button>
        </Link>
      </div>
    </div>
  );
}
