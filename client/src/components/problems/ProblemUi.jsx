import { Navigate } from 'react-router-dom';
import { accessRedirect, displayLabel } from '../../utils/problems.js';
import { authRequestError } from '../../utils/auth.js';

export function ProblemBadge({ value }) {
  return <span className={`problem-badge problem-badge--${value}`}>{displayLabel(value)}</span>;
}

export function TopicTags({ topics, catalog }) {
  return (
    <ul className="problem-tags" aria-label="Topics">
      {topics.map((topic) => <li key={topic}>{catalog.find(({ id }) => id === topic)?.label ?? topic}</li>)}
    </ul>
  );
}

export function ProblemRequestState({ resource, loading = 'Loading…' }) {
  return resource.error ? <ProblemError error={resource.error} retry={resource.retry} />
    : <p className="problem-panel problem-state" role="status">{loading}</p>;
}

export function ProblemError({ error, retry, fallback = 'Could not reach CodeCampus. Please try again.' }) {
  const redirect = accessRedirect(error);
  if (redirect) return <Navigate replace to={redirect} />;
  if (!error) return null;
  return <div className="auth-message auth-error" role="alert">
    <p>{authRequestError(error, fallback)}</p>
    {retry && <button className="problem-link" type="button" onClick={retry}>Retry</button>}
  </div>;
}
