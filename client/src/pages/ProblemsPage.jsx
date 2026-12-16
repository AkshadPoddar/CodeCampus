import { useCallback } from 'react';
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ProblemFilters } from '../components/problems/ProblemFilters.jsx';
import { ProblemBadge, ProblemError, ProblemRequestState, TopicTags } from '../components/problems/ProblemUi.jsx';
import { useProblemMutation, useProblemResource } from '../hooks/useProblemRequest.js';
import { adminProblemUrl, adminProblemsUrl, libraryUrl, topicsUrl } from '../services/problemService.js';
import { accessRedirect, displayLabel, libraryEmptyMessage, libraryQuery, lifecycleActions, updateLibraryQuery } from '../utils/problems.js';

const progressBadges = {
  solved: { label: 'Solved (Verified)', style: 'accepted' },
  practice_solved: { label: 'Solved (Practice)', style: 'accepted_output_based' },
  attempted: { label: 'Attempted', style: 'queued' },
  not_attempted: { label: 'Not attempted', style: 'queued' },
};

function ProgressBadge({ value }) {
  const { label, style } = progressBadges[value] ?? progressBadges.not_attempted;
  return <span className={`problem-badge judge-verdict--${style}`}>{label}</span>;
}

export function Pagination({ metadata, setPage, label = 'Problem pages' }) {
  const { hasPreviousPage, hasNextPage, page, totalPages } = metadata;
  if (totalPages <= 1 && page <= 1) return null;
  return <nav className="problem-pagination" aria-label={label}>
    <button className="problem-button" type="button" disabled={!hasPreviousPage} onClick={() => setPage(page - 1)}>
      <ArrowLeft size={15} aria-hidden="true" /> Previous
    </button>
    <span>Page {page} of {Math.max(totalPages, 1)}</span>
    <button className="problem-button" type="button" disabled={!hasNextPage} onClick={() => setPage(page + 1)}>
      Next <ArrowRight size={15} aria-hidden="true" />
    </button>
  </nav>;
}

export function ProblemTable({ items, topics, administrator, onUpdated }) {
  const location = useLocation();
  const { pending, error, submit } = useProblemMutation();
  const state = { librarySearch: location.search };
  const showProgress = items.some((item) => item.progress);

  function transition(problem, action) {
    if (['unpublish', 'archive'].includes(action) &&
        !window.confirm(`${displayLabel(action)} “${problem.title}”?`)) return;
    void submit('post', `${adminProblemUrl(problem.id)}/${action}`, undefined, onUpdated);
  }

  if (accessRedirect(error)) return <ProblemError error={error} />;
  return <>
    <ProblemError error={error} />
    <div className="problem-table-wrap">
      <table className="problem-table">
        <caption className="sr-only">{administrator ? 'All problems with management actions' : 'Published problems'}</caption>
        <thead><tr>
          <th scope="col">#</th><th scope="col">Title</th><th scope="col">Difficulty</th><th scope="col">Topics</th>
          {showProgress && <th scope="col">Progress</th>}
          {administrator && <><th scope="col">Status</th><th scope="col">Updated</th></>}
          <th scope="col">Actions</th>
        </tr></thead>
        <tbody>{items.map((problem) => <tr key={problem.problemNumber}>
          <td data-label="Number" className="problem-number">{problem.problemNumber}</td>
          <th scope="row" data-label="Title"><Link className="problem-title-link"
            to={administrator ? `${adminProblemUrl(problem.id)}/preview` : `${libraryUrl}/${problem.slug}`}
            state={state}>{problem.title}</Link></th>
          <td data-label="Difficulty"><ProblemBadge value={problem.difficulty} /></td>
          <td data-label="Topics"><TopicTags topics={problem.topics} catalog={topics} /></td>
          {showProgress && <td data-label="Progress"><ProgressBadge value={problem.progress} /></td>}
          {administrator && <>
            <td data-label="Status"><ProblemBadge value={problem.status} /></td>
            <td data-label="Updated"><time dateTime={problem.updatedAt}>{new Date(problem.updatedAt).toLocaleDateString()}</time></td>
          </>}
          <td data-label="Actions">
            {administrator ? <div className="problem-row-actions">
              <Link className="problem-link" to={`${adminProblemUrl(problem.id)}/preview`} state={state}>Preview</Link>
              {problem.status === 'draft' && <Link className="problem-link" to={`${adminProblemUrl(problem.id)}/edit`} state={state}>Edit</Link>}
              <Link className="problem-link" to={`${adminProblemUrl(problem.id)}/test-cases`} state={state}>
                {problem.status === 'draft' ? 'Manage test cases' : 'View test cases'}
              </Link>
              {lifecycleActions(problem.status).map((action) => <button key={action} type="button"
                className="problem-link" disabled={pending} onClick={() => transition(problem, action)}>{displayLabel(action)}</button>)}
            </div> : <Link className="problem-link problem-icon-link" to={`${libraryUrl}/${problem.slug}`} state={state}
              aria-label={`Open ${problem.title}`}>Open <ArrowRight size={15} aria-hidden="true" /></Link>}
          </td>
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}

export function ProblemsPage({ administrator = false }) {
  const [params, setParams] = useSearchParams();
  const query = libraryQuery(params, administrator);
  const base = administrator ? adminProblemsUrl : libraryUrl;
  const topics = useProblemResource(topicsUrl);
  const results = useProblemResource(`${base}?${query}`);
  const update = useCallback((changes, options) => {
    setParams((current) => updateLibraryQuery(current, changes), options);
  }, [setParams]);

  return <div className="page-container problem-page">
    <header className="problem-page-heading">
      <div>
        <h1>{administrator ? 'Manage Problems' : 'Problem Library'}</h1>
        <p className="page-description">{administrator
          ? 'Create drafts, manage test cases, and publish problems for campus practice.'
          : 'Explore data structures and algorithms by difficulty and topic.'}</p>
      </div>
      {administrator && <Link className="button-primary" to={`${adminProblemsUrl}/new`} state={{ librarySearch: `?${query}` }}>
        <Plus size={17} aria-hidden="true" /> Create problem
      </Link>}
    </header>
    {!topics.data ? <ProblemRequestState resource={topics} loading="Loading topics…" /> :
      <ProblemFilters query={query} topics={topics.data.topics} administrator={administrator}
        onChange={update} onClear={() => setParams({})} />}
    {!results.data ? <ProblemRequestState resource={results} loading="Loading problems…" /> : <>
      <p className="problem-result-count" role="status">{results.data.pagination.totalItems}
        {administrator ? ' matching problems' : ' matching published problems'}</p>
      {results.data.items.length ? <ProblemTable items={results.data.items} topics={topics.data?.topics ?? []}
        administrator={administrator} onUpdated={results.retry} />
        : <p className="problem-panel problem-state">{libraryEmptyMessage(query, administrator)}</p>}
      <Pagination metadata={results.data.pagination} setPage={(page) => update({ page })} />
    </>}
  </div>;
}
