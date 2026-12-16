import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CodeBlock } from '../components/problems/ProblemContent.jsx';
import { ProblemRequestState } from '../components/problems/ProblemUi.jsx';
import { ExecutionResult, VerdictBadge } from '../components/judge/ExecutionResult.jsx';
import { useExecutionPolling } from '../hooks/useExecutionPolling.js';
import { useProblemResource } from '../hooks/useProblemRequest.js';
import {
  executionLabel, executionVerification, gradingMethodLabel, historyVerdicts, problemHistoryUrl, submissionsUrl, submissionUrl,
} from '../services/judgeService.js';
import { Pagination } from './ProblemsPage.jsx';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const positiveInteger = /^[1-9]\d{0,4}$/;

export function SubmissionTable({ items }) {
  return <div className="problem-table-wrap">
    <table className="problem-table judge-history">
      <caption className="sr-only">Your code submissions</caption>
      <thead><tr>
        <th scope="col">Problem</th><th scope="col">Verdict</th><th scope="col">Cases</th>
        <th scope="col">CPU time / runtime</th><th scope="col">Memory</th><th scope="col">Submitted</th><th scope="col">Details</th>
      </tr></thead>
      <tbody>{items.map((job) => <tr key={job.submissionId}>
        <th scope="row" data-label="Problem"><Link className="problem-title-link" to={`/problems/${job.problemSlug}`}>
          {job.problemNumber}. {job.problemTitle}
        </Link><small className="judge-table-label">Java · {job.submissionId.slice(-8)}</small></th>
        <td data-label="Verdict"><VerdictBadge value={job.verdict ?? job.status} />
          {job.gradingMethod && <small className="judge-table-label">{gradingMethodLabel(job.gradingMethod)}</small>}
          {executionVerification(job) && <small className="judge-table-label">Execution verification · {executionVerification(job)}</small>}
          {job.simulated && <small className="judge-table-label">Simulated</small>}</td>
        <td data-label="Cases">{job.executedCases ?? 0} / {job.totalCases} evaluated
          {job.comparedCases > 0 && <small className="judge-table-label">{job.matchedCases} / {job.comparedCases} outputs matched</small>}
          {(job.verifiedCases > 0 || job.verifiedCases == null) && job.verdict && <small className="judge-table-label">{job.passedCases} passed</small>}
        </td>
        <td data-label="CPU time / runtime">{job.reportedMetrics?.cpuTime != null
          ? <>{job.reportedMetrics.cpuTime}<small className="judge-table-label">Provider-reported</small></>
          : job.runtimeMs == null ? 'Not available' : `${job.runtimeMs} ms`}</td>
        <td data-label="Memory">{job.reportedMetrics?.memory != null
          ? <>{job.reportedMetrics.memory}<small className="judge-table-label">Provider-reported</small></>
          : job.memoryKb == null ? 'Not available' : `${job.memoryKb} KB`}</td>
        <td data-label="Submitted"><time dateTime={job.createdAt}>{new Date(job.createdAt).toLocaleString()}</time></td>
        <td data-label="Details"><Link className="problem-link" aria-label={`View submission for ${job.problemTitle}`}
          to={submissionUrl(job.submissionId)}>View details</Link></td>
      </tr>)}</tbody>
    </table>
  </div>;
}

export function SubmissionsPage() {
  const [params, setParams] = useSearchParams();
  const slug = params.get('slug') ?? '';
  const verdict = params.get('verdict') ?? '';
  const page = params.get('page') ?? '1';
  const query = new URLSearchParams({ page: positiveInteger.test(page) ? page : '1' });
  if (historyVerdicts.includes(verdict)) query.set('verdict', verdict);
  const history = useProblemResource(`${slugPattern.test(slug) ? problemHistoryUrl(slug) : submissionsUrl}?${query}`);

  function setFilter(name, value) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (name !== 'page') next.delete('page');
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    });
  }

  return <div className="page-container problem-page">
    <header className="problem-page-heading"><div><h1>Submissions</h1>
      <p className="page-description">Review your Java solutions and judging results.</p></div>
      <Link className="problem-link" to="/problems">Browse problems</Link></header>
    <HistoryFilters key={slug} slug={slug} verdict={verdict} setFilter={setFilter} />
    {!history.data ? <ProblemRequestState resource={history} loading="Loading submissions…" /> : <>
      {history.data.items.length ? <SubmissionTable items={history.data.items} />
        : <p className="problem-panel problem-state">No submissions match these filters.</p>}
      <Pagination metadata={history.data.pagination} setPage={(value) => setFilter('page', value)} label="Submission pages" />
    </>}
  </div>;
}

function HistoryFilters({ slug, verdict, setFilter }) {
  const [value, setValue] = useState(slug);
  return <form className="problem-panel judge-filters" onSubmit={(event) => {
    event.preventDefault();
    setFilter('slug', value.trim().toLowerCase());
  }}>
    <label>Problem slug <input value={value} onChange={(event) => setValue(event.target.value)} maxLength={120}
      pattern="[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*" placeholder="two-sum" /></label>
    <button type="submit" className="problem-button">Apply problem filter</button>
    <label>Verdict <select value={verdict} onChange={(event) => setFilter('verdict', event.target.value)}>
      <option value="">All verdicts</option>
      {historyVerdicts.map((value) => <option key={value} value={value}>{executionLabel(value)}</option>)}
    </select></label>
  </form>;
}

export function SubmissionDetailsPage() {
  const { id } = useParams();
  const polling = useExecutionPolling(submissionUrl(id));
  const job = polling.job;
  return <div className="page-container problem-page">
    <Link className="problem-link" to="/submissions">Back to submission history</Link>
    <header className="problem-page-heading"><div>
      <h1>{job ? job.problemTitle : 'Submission details'}</h1>
      {job && <p className="page-description">Java · Revision {job.revision} · <time dateTime={job.createdAt}>{new Date(job.createdAt).toLocaleString()}</time></p>}
    </div></header>
    <section className="problem-panel judge-summary" aria-label="Submission result"><ExecutionResult polling={polling} /></section>
    {job && <section className="problem-panel judge-summary" aria-label="Submitted code">
      <CodeBlock label="Submitted source code" value={job.sourceCode} />
      <div className="judge-inline">
        <Link className="problem-link" to={`/problems/${job.problemSlug}`}>Return to problem</Link>
        <Link className="problem-link" to={`/problems/${job.problemSlug}?submission=${job.submissionId}`}>Load submitted code</Link>
      </div>
    </section>}
  </div>;
}

export function CodingProgressStats({ stats }) {
  return <dl className="judge-stats">{[
    ['Practice solved (output-based)', 'practiceSolvedProblems'], ['Verified solved', 'solvedProblems'],
    ['Verified easy solved', 'easySolved'], ['Verified medium solved', 'mediumSolved'],
    ['Verified hard solved', 'hardSolved'], ['Problems with verified attempts', 'attemptedProblems'],
  ].map(([label, field]) => <div key={field}><dt>{label}</dt><dd>{stats[field] ?? 0}</dd></div>)}</dl>;
}

export function StudentJudgeProgress() {
  const progress = useProblemResource('/student/progress/summary');
  const recent = useProblemResource('/submissions?limit=5');
  return <section className="problem-panel judge-summary" aria-labelledby="practice-progress">
    <div className="judge-inline"><h2 id="practice-progress">Coding progress</h2>
      <Link className="problem-link" to="/submissions">View submission history</Link></div>
    {!progress.data ? <ProblemRequestState resource={progress} loading="Loading coding progress…" />
      : <CodingProgressStats stats={progress.data} />}
    <h3>Recent submissions</h3>
    {!recent.data ? <ProblemRequestState resource={recent} loading="Loading recent submissions…" />
      : recent.data.items.length ? <SubmissionTable items={recent.data.items} /> : <p>No recent submissions.</p>}
  </section>;
}

export function JudgeUsagePage() {
  const usage = useProblemResource('/admin/judge/usage');
  const data = usage.data;
  return <div className="page-container problem-page">
    <header className="problem-page-heading"><div><h1>Judge Usage</h1>
      <p className="page-description">Daily execution credits and current queue activity.</p></div>
      <button type="button" className="problem-button" onClick={usage.retry}>Refresh usage</button></header>
    {!data ? <ProblemRequestState resource={usage} loading="Loading judge usage…" /> :
      <section className="problem-panel judge-summary">
        <h2>{data.enabled ? data.provider === 'mock' ? 'Mock judge · simulated credits' : 'JDoodle' : 'Judge disabled'}</h2>
        <dl className="judge-stats">{[
          ['Daily limit', 'dailyLimit'], ['Consumed', 'consumed'], ['Reserved', 'reserved'], ['Uncertain', 'uncertain'],
          ['Available to queue', 'remaining'], ['Queued jobs', 'queued'], ['Running jobs', 'running'],
          ...(data.provider === 'jdoodle' ? [
            ['JDoodle reported used', 'providerReported'], ['JDoodle reported remaining', 'providerRemaining'],
          ] : []),
        ].map(([label, field]) => <div key={field}><dt>{label}</dt><dd>{data[field] ?? 'Not available'}</dd></div>)}</dl>
        <p>Budget reset {data.resetAt ? new Date(data.resetAt).toLocaleString() : 'not scheduled'}</p>
        <p>Last provider check {data.lastReconciledAt ? new Date(data.lastReconciledAt).toLocaleString() : 'not available'}</p>
      </section>}
  </div>;
}
