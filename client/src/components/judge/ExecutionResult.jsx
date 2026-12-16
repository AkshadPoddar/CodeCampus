import { Link } from 'react-router-dom';
import { CodeBlock } from '../problems/ProblemContent.jsx';
import { ProblemError } from '../problems/ProblemUi.jsx';
import { executionLabel, executionVerification, gradingMethodLabel, inferredExecutionError, submissionUrl } from '../../services/judgeService.js';

export function VerdictBadge({ value }) {
  return <span className={`problem-badge judge-verdict judge-verdict--${value}`}>{executionLabel(value)}</span>;
}

export function ExecutionMetrics({ job, live }) {
  const reported = job.reportedMetrics;
  return <dl className="judge-stats">
    {(live || reported?.cpuTime != null || reported?.memory != null) && <>
      <div><dt>Provider-reported CPU time</dt><dd>{reported?.cpuTime ?? 'Not available'}</dd></div>
      <div><dt>Provider-reported memory</dt><dd>{reported?.memory ?? 'Not available'}</dd></div>
    </>}
    {(!live || job.runtimeMs != null) && <div><dt>Runtime</dt><dd>{job.runtimeMs == null ? 'Not available' : `${job.runtimeMs} ms`}</dd></div>}
    {(!live || job.memoryKb != null) && <div><dt>Memory</dt><dd>{job.memoryKb == null ? 'Not available' : `${job.memoryKb} KB`}</dd></div>}
    {'durationMs' in job && <div><dt>Judging time</dt><dd>{job.durationMs == null ? 'Not available' : `${job.durationMs} ms`}</dd></div>}
  </dl>;
}

export function ExecutionResult({ polling, workspace = false }) {
  const { job, error, paused, retry } = polling;
  const verification = job && executionVerification(job);
  const grading = gradingMethodLabel(job?.gradingMethod);
  const live = job?.executionMode === 'live';
  if (!job && !error && !paused) return <p role="status">{workspace ? 'Run code or submit a solution to see results.' : 'Loading submission…'}</p>;
  return <div className="judge-results">
    <ProblemError error={error} retry={paused ? retry : undefined} />
    {paused && !error && <div className="auth-message" role="status">
      Status updates paused. The judge may still be processing this request.
      <button className="problem-link" type="button" onClick={retry}>Resume checking</button>
    </div>}
    {job && <>
      <div className="judge-inline" role="status">
        <VerdictBadge value={job.verdict ?? job.status} />
        {job.simulated && <span className="problem-badge problem-badge--medium">Simulated</span>}
        {workspace && job.submissionId && <Link className="problem-link" to={submissionUrl(job.submissionId)}>Submission details</Link>}
      </div>
      {job.publicMessage && <p>{job.publicMessage}</p>}
      {job.retryAt && <p>Try after <time dateTime={job.retryAt}>{new Date(job.retryAt).toLocaleString()}</time>.</p>}
      {job.type !== 'custom-run' && <p>
        {job.executedCases ?? 0} of {job.totalCases} evaluated
        {job.comparedCases > 0 && <> · {job.matchedCases} of {job.comparedCases} outputs matched</>}
        {job.verifiedCases > 0 && <> · {job.passedCases} verified passed</>}
        {job.verifiedCases == null && job.verdict && <> · {job.passedCases} of {job.totalCases} cases passed</>}
      </p>}
      {(grading || verification) && <dl className="judge-stats">
        {grading && <div><dt>Grading method</dt><dd>{grading}</dd></div>}
        {verification && <div><dt>Execution verification</dt><dd>{verification}</dd></div>}
      </dl>}
      {job.verdict && <ExecutionMetrics job={job} live={live} />}
      {job.cases?.map((item) => <details className="judge-case" key={item.caseId ?? item.order} open>
        <summary>{job.type === 'custom-run' ? 'Custom input' : `Sample order ${item.order}`} · {executionLabel(item.verdict)}</summary>
        <div className="problem-code-grid">
          <CodeBlock label="Input" value={item.input} />
          {item.expectedOutput !== undefined && <CodeBlock label="Expected output" value={item.expectedOutput} />}
        </div>
        {item.output != null && <CodeBlock label={inferredExecutionError(item.verdict) ? 'Provider diagnostic' : 'Actual output'} value={item.output} />}
        {item.stderr != null && <CodeBlock label="Standard error" value={item.stderr} />}
        {item.compileOutput != null && <CodeBlock label="Compiler output" value={item.compileOutput} />}
        {job.cases.length > 1 && <ExecutionMetrics job={item} live={live} />}
      </details>)}
    </>}
  </div>;
}
