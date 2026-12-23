import { useEffect, useId, useMemo, useRef } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react';
import { ProblemBadge, TopicTags } from '../problems/ProblemUi.jsx';
import { dateTime, label, percentage, phase6Error, problemPath } from '../../utils/phase6.js';
import { useRetryDeadline } from '../../hooks/useRetryDeadline.js';
import './phase6.css';

export function PageHeading({ title, description, children }) {
  return <header className="problem-page-heading"><div><h1>{title}</h1><p className="page-description">{description}</p></div>{children}</header>;
}

export function EmptyState({ children }) {
  return <p className="problem-panel problem-state">{children}</p>;
}
export function LoadingState({ children = 'Loading…' }) {
  return <div className="problem-panel p6-loading" role="status" aria-busy="true"><p>{children}</p><span className="p6-skeleton" /><span className="p6-skeleton" /></div>;
}
export function Phase6Error({ error, retry, reload, localized = false }) {
  const normalized = useMemo(() => error ? phase6Error(error) : null, [error]);
  const waiting = useRetryDeadline(normalized?.retryAt);
  if (!normalized) return null;
  const { status, message, fields, retryAt } = normalized;
  if (!localized && status === 401) return <Navigate to="/login" replace />;
  if (!localized && status === 403) return <Navigate to="/unauthorized" replace />;
  return <div className="auth-message auth-error p6-error" role="alert">
    <p>{message}</p>
    {fields.length > 0 && <ul className="problem-form-errors">{fields.map((issue, index) => <li key={index}>{issue.field && `${issue.field}: `}{issue.message}</li>)}</ul>}
    {status === 409 && <p>Reload the current version before retrying a changed request.</p>}
    {retryAt && <p>Retry available {dateTime(retryAt)}.</p>}
    <div className="problem-row-actions">
      {status === 409 && reload && <button type="button" className="problem-button" onClick={reload}>Reload current data</button>}
      {retry && <button type="button" className="problem-button" disabled={waiting} onClick={retry}><RefreshCw size={14} aria-hidden="true" /> Retry</button>}
    </div>
  </div>;
}
export function ResourceState({ resource, loading }) {
  return resource.error ? <Phase6Error error={resource.error} retry={resource.retry} /> : <LoadingState>{loading}</LoadingState>;
}
export function PaginationControls({ pagination, onPage, name = 'Results' }) {
  if (!pagination) return null;
  const { page, totalPages, totalItems, hasPreviousPage, hasNextPage } = pagination;
  return <nav className="problem-pagination" aria-label={`${name} pagination`}>
    <button type="button" className="problem-button" disabled={!hasPreviousPage} onClick={() => onPage(page - 1)}><ArrowLeft size={15} aria-hidden="true" /> Previous</button>
    <span>{totalItems} {totalItems === 1 ? 'result' : 'results'} · Page {page} of {Math.max(1, totalPages)}</span>
    <button type="button" className="problem-button" disabled={!hasNextPage || page >= 1000} onClick={() => onPage(page + 1)}>Next <ArrowRight size={15} aria-hidden="true" /></button>
  </nav>;
}
export function ProgressIndicator({ name, value, detail }) {
  const finite = Number.isFinite(value);
  return <div className="p6-progress"><div><span>{name}</span><strong>{finite ? percentage(value) : 'Not applicable'}</strong></div>
    {finite && <progress aria-label={name} value={Math.max(0, Math.min(100, value))} max={100} />}
    {detail && <small>{detail}</small>}
  </div>;
}
export function StatusBadge({ value }) {
  return <span className={`problem-badge p6-status p6-status--${value}`}>{label(value)}</span>;
}
export function ProblemReference({ problem, problemId, availability = 'available', topics = false, link = true }) {
  return <div className="p6-problem-reference"><div className="problem-detail-meta">
    {link && problem?.slug && availability === 'available' ? <Link className="problem-title-link" to={problemPath(problem.slug)}>{problem.title}</Link>
      : <strong>{problem?.title ?? `Problem ${problemId ?? 'unavailable'}`}</strong>}
    {problem?.problemNumber != null && <small className="problem-number">#{problem.problemNumber}</small>}
    {problem?.difficulty && <ProblemBadge value={problem.difficulty} />}
    {availability !== 'available' && <StatusBadge value="unavailable" />}
  </div>{topics && problem?.topics?.length > 0 && <TopicTags topics={problem.topics} catalog={[]} />}</div>;
}
export function Modal({ title, onClose, busy = false, wide = false, children }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element.showModal();
    return () => {
      if (element.open) element.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return <dialog ref={dialog} className={`p6-modal${wide ? ' p6-modal-wide' : ''}`} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="p6-modal-inner"><header className="p6-section-heading"><h2 id={titleId}>{title}</h2>
      <button type="button" className="problem-button" disabled={busy} onClick={onClose}>Close</button></header>{children}</div>
  </dialog>;
}
