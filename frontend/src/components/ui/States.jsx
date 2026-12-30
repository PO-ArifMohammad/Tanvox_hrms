import { AlertTriangle } from 'lucide-react';
import { EmptyState } from '../Primitives';

export function Spinner({ small }) {
  return <span className={`spinner ${small ? 'spinner--sm' : ''}`} role="progressbar" aria-label="Loading" />;
}

export function Loading({ label = 'Loading…' }) {
  return <div className="page-state"><Spinner /><span>{label}</span></div>;
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="page-state page-state--error" role="alert">
      <AlertTriangle size={22} />
      <p className="page-state__title">Couldn’t load this</p>
      <span>{error?.message ?? 'Something went wrong.'}</span>
      {onRetry && <button className="btn btn--ghost btn--sm" onClick={onRetry}>Try again</button>}
    </div>
  );
}

/**
 * Renders loading / error / empty states for a TanStack query, then the children.
 *   <QueryState query={q} empty={(d) => !d.length} emptyTitle="No leave yet">{(data) => …}</QueryState>
 */
export function QueryState({ query, children, empty, emptyTitle = 'Nothing here yet', emptyBody = '' }) {
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (empty?.(query.data)) return <EmptyState title={emptyTitle} body={emptyBody} />;
  return children(query.data);
}
