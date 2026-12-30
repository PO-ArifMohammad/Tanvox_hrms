import { Link } from 'react-router-dom';

export default function NotFoundPage({ forbidden }) {
  return (
    <div className="page-state" style={{ minHeight: '70vh' }}>
      <span className="mono" style={{ fontSize: 46, color: 'var(--rule-strong)' }}>{forbidden ? '403' : '404'}</span>
      <p className="page-state__title">{forbidden ? 'This page isn’t part of your access level' : 'This page doesn’t exist'}</p>
      <span>{forbidden ? 'Ask your administrator if you think you should have access.' : 'The link may be old, or the record may have been removed.'}</span>
      <Link className="btn btn--primary btn--sm" to="/dashboard">Back to dashboard</Link>
    </div>
  );
}
