import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useProblemResource } from '../hooks/useProblemRequest.js';
import { usePhase6Mutation } from '../hooks/usePhase6Mutation.js';
import { useRetryDeadline } from '../hooks/useRetryDeadline.js';
import { phase6Actions, phase6Urls } from '../services/phase6Service.js';
import { dateTime, label, phase6Error } from '../utils/phase6.js';
import { revisionCategories } from '../utils/revisionReview.js';
import { EmptyState, PageHeading, PaginationControls, Phase6Error, ProblemReference, ResourceState, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { RevisionReviewDialog } from '../components/phase6/RevisionReviewDialog.jsx';

export function RevisionOverview({ data }) {
  return <dl className="p6-stat-grid" aria-label="Revision overview">
    {[
      ['Due today', data.dueTodayCount], ['Overdue', data.overdueCount], ['Upcoming', data.upcomingCount],
      ['Reviewed today', data.reviewedToday.total], ['Official practice', data.reviewedToday.officialPractice], ['Self-reported', data.reviewedToday.selfReported],
    ].map(([title, value]) => <div key={title} className="problem-panel p6-stat"><dt>{title}</dt><dd>{value}</dd></div>)}
  </dl>;
}
export function RevisionQueue({ items, onReview, empty = 'No revisions on this page.' }) {
  if (!items.length) return <EmptyState>{empty}</EmptyState>;
  return <ul className="p6-list">{items.map((item) => <li key={item.id} className="problem-panel p6-row">
    <div className="p6-section"><ProblemReference problem={item.problem} problemId={item.problemId} availability={item.availability} topics />
      <p className="p6-muted">Stage {item.stage} · Interval {item.intervalDays} days · Due {dateTime(item.nextReviewAt, item.scheduleTimezone)} · {item.scheduleTimezone}</p>
      {item.priorityScore != null && <p className="p6-muted">Priority {Math.round(item.priorityScore)} / 100</p>}
      {item.reasons?.length > 0 && <ul className="p6-inline-list p6-muted">{item.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
    </div><div className="p6-actions"><StatusBadge value={item.availability} />
      <button type="button" className="problem-button" disabled={!item.reviewable || item.availability !== 'available'} onClick={() => onReview(item)}>{item.reviewable ? 'Review' : 'Review unavailable'}</button>
    </div>
  </li>)}</ul>;
}
export function RevisionHistory({ items, problemNames = new Map() }) {
  if (!items.length) return <EmptyState>No revision history yet. Your recorded reviews will appear here.</EmptyState>;
  return <ul className="p6-list">{items.map((item) => <li key={item.id} className="problem-panel p6-row">
    <div><strong>{problemNames.get(item.problemId) ?? `Problem ${item.problemId}`}</strong>
      <p className="p6-muted">Reviewed {dateTime(item.reviewedAt, item.scheduleTimezone)} · {item.reviewType === 'official-practice' ? 'Official practice' : 'Conceptual (self-reported)'}</p>
      <p className="p6-muted">Stage {item.previousStage} → {item.resultingStage} · Next due {dateTime(item.nextReviewAt, item.scheduleTimezone)}</p>
      {item.notes && <p className="problem-copy">{item.notes}</p>}
      {item.submissionId && <Link to={`/submissions/${encodeURIComponent(item.submissionId)}`} className="problem-link">Submission evidence · {item.submissionSuccessful ? 'Successful' : 'Unsuccessful'}</Link>}
    </div><StatusBadge value={item.outcome} />
  </li>)}</ul>;
}

export function ReconciliationPanel({ reconciliation, result, onReconcile, pending, error }) {
  const later = useRetryDeadline(reconciliation.nextSweepAt);
  const retryAt = useMemo(() => error ? phase6Error(error).retryAt : null, [error]);
  const rateLimited = useRetryDeadline(retryAt);
  return <section className="problem-panel p6-panel" aria-label="Revision synchronization">
    <div className="p6-section-heading"><div><h2>Revision synchronization</h2><p className="p6-muted">{reconciliation.state === 'caught-up' ? 'Your revision schedule is up to date.' : 'Some practice history may still need revision schedules.'}</p></div>
      <button type="button" className="problem-button" disabled={pending || rateLimited || (reconciliation.state === 'caught-up' && Boolean(later))} onClick={onReconcile}>{pending ? 'Checking practice history…' : 'Check practice history'}</button>
    </div>{result && <p role="status" className="p6-muted">Scanned {result.scanned} · Created {result.created} · {label(result.state)}</p>}
    {reconciliation.nextSweepAt && <p className="p6-muted">Next check {dateTime(reconciliation.nextSweepAt)}</p>}
    <Phase6Error error={error} />
  </section>;
}

export function StudentRevisionsPage() {
  const [category, setCategory] = useState('today');
  const [page, setPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [problemFilter, setProblemFilter] = useState('');
  const [review, setReview] = useState(null);
  const [notice, setNotice] = useState('');
  const [reconciliationResult, setReconciliationResult] = useState(null);
  const attempt = useRef(null);
  const overview = useProblemResource(phase6Urls.revisionOverview);
  const queue = useProblemResource(phase6Urls.revisions({ category, page }));
  const history = useProblemResource(phase6Urls.revisionHistory({ page: historyPage, problemId: problemFilter }));
  const reconcile = usePhase6Mutation();
  const names = new Map([...overview.data?.recommendedQueue ?? [], ...overview.data?.upcomingPreview ?? [], ...queue.data?.items ?? []]
    .filter(({ problem }) => problem).map(({ problemId, problem }) => [problemId, problem.title]));
  for (const item of history.data?.items ?? []) if (!names.has(item.problemId)) names.set(item.problemId, `Problem ${item.problemId}`);
  if (problemFilter && !names.has(problemFilter)) names.set(problemFilter, `Problem ${problemFilter}`);

  function reload() { overview.retry(); queue.retry(); history.retry(); }
  function closeAndReload() { setReview(null); reload(); }
  return <div className="page-container problem-page phase6-page">
    <PageHeading title="Revisions" description="Review previously completed problems and build lasting recall."><button type="button" className="problem-button" onClick={reload}>Refresh revisions</button></PageHeading>
    {notice && <p className="auth-message" role="status">{notice}</p>}
    {overview.data ? <>
      <RevisionOverview data={overview.data} />
      <ReconciliationPanel reconciliation={overview.data.reconciliation} result={reconciliationResult} pending={reconcile.pending} error={reconcile.error}
        onReconcile={() => void reconcile.submit(phase6Actions.reconcile, (result) => { setReconciliationResult(result); overview.retry(); queue.retry(); })} />
      <section className="p6-section" aria-labelledby="recommended-revisions"><h2 id="recommended-revisions">Recommended reviews</h2>
        <RevisionQueue items={overview.data.recommendedQueue} onReview={setReview} empty="No recommended reviews right now. Explore the due queue or continue practicing." />
      </section>
    </> : <ResourceState resource={overview} loading="Loading revision overview…" />}
    <section className="p6-section" aria-labelledby="revision-queue"><div className="p6-section-heading"><h2 id="revision-queue">Revision queue</h2>
      <label className="problem-field">Queue category<select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
        {revisionCategories.map((value) => <option key={value} value={value}>{label(value)}{value === 'unavailable' && overview.data ? ` (${overview.data.unavailableCount})` : ''}</option>)}
      </select></label></div>
      {queue.data ? <><RevisionQueue items={queue.data.items} onReview={setReview} empty={category === 'today' ? 'No revisions are due today. Keep practicing to build your revision schedule.' : `No ${category} revisions.`} />
        <PaginationControls name="Revision queue" pagination={queue.data.pagination} onPage={setPage} /></> : <ResourceState resource={queue} loading="Loading revision queue…" />}
    </section>
    <section className="p6-section" aria-labelledby="revision-history"><div className="p6-section-heading"><h2 id="revision-history">Revision history</h2>
      <label className="problem-field">Filter history by problem<select value={problemFilter} onChange={(event) => { setProblemFilter(event.target.value); setHistoryPage(1); }}>
        <option value="">All problems</option>{[...names].map(([id, title]) => <option key={id} value={id}>{title}</option>)}
      </select></label></div>
      {history.data ? <><RevisionHistory items={history.data.items} problemNames={names} /><PaginationControls name="Revision history" pagination={history.data.pagination} onPage={setHistoryPage} /></>
        : <ResourceState resource={history} loading="Loading revision history…" />}
    </section>
    {review && <RevisionReviewDialog key={`${review.id}:${review.version}`} schedule={review} attemptRef={attempt} onClose={() => setReview(null)} onReload={closeAndReload}
      onSuccess={({ review: recorded }) => { setNotice(`Review recorded. Next review ${dateTime(recorded.nextReviewAt, recorded.scheduleTimezone)}.`); closeAndReload(); }} />}
  </div>;
}
