import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageHeading, Phase6Error, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { CaseContent, CodeBlock } from '../components/problems/ProblemContent.jsx';
import { ConfirmAction, DataState, SelectField } from '../components/phase7/Phase7Ui.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { phase7Read, useDeadline, usePhase7Mutation, usePhase7Resource } from '../hooks/usePhase7.js';
import { pollExecution } from '../services/executionPolling.js';
import { byteSize, executionLabel, executionPending, retryKey } from '../services/judgeService.js';
import { assessmentJobDisplay, assessmentPath, attemptDraftPrefix, attemptPath, clearAssessmentDrafts, clockAnchor, countdown, draftKey, istDate, readDraft, remainingAt, saveDraft, withQuery } from '../utils/phase7.js';
import { label } from '../utils/phase6.js';

const MonacoEditor = lazy(() => import('../components/judge/MonacoEditor.jsx'));

export function AssessmentWorkspace() {
  const { attemptId } = useParams();
  const { user } = useAuth();
  const url = attemptPath(attemptId);
  const resource = usePhase7Resource(url, { reconcile: true, interval: 15000, retain: true });
  useEffect(() => {
    if ([401, 403, 404].includes(resource.error?.response?.status)) clearAssessmentDrafts({ userId: user.id, attemptId });
  }, [resource.error, user.id, attemptId]);
  return <div className="page-container phase6-page p7-page">
    <DataState resource={resource}>{({ attempt }) => <AttemptContent key={attempt.status === 'in-progress' ? 'active' : 'terminal'} attempt={attempt} resource={resource} url={url} />}</DataState>
  </div>;
}
function AttemptContent({ attempt, resource, url }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(attempt.problems?.[0]?.problemId ?? '');
  const [finish, setFinish] = useState(false);
  const [newJob, setNewJob] = useState(null);
  const [polled, setPolled] = useState(null);
  const [pollRetry, setPollRetry] = useState(0);
  const [viewJobId, setViewJobId] = useState(null);
  const active = attempt.status === 'in-progress';
  const remaining = useDeadline(resource, attempt.deadlineAt);
  const expired = active && remaining <= 0;
  const expiryChecked = useRef(false);
  const history = usePhase7Resource(withQuery(`${url}/executions`, { limit: 25 }), { reconcile: true, interval: 15000, retain: true });
  const initialJob = newJob ?? history.data?.items.find(executionPending);
  const jobId = viewJobId ?? initialJob?.id;
  const currentPoll = polled && polled.id === jobId ? polled : null;
  const job = currentPoll?.job ?? initialJob;
  const pollingError = currentPoll?.error;
  const paused = currentPoll?.paused;
  const pending = executionPending(job) || (jobId && job?.id !== jobId);
  const draftScope = attemptDraftPrefix(user.id, attempt.assessmentId, attempt.id);
  const problem = attempt.problems?.find((item) => item.problemId === selected) ?? attempt.problems?.[0];
  const problemResource = usePhase7Resource(active && !expired && problem ? `${url}/problems/${problem.problemId}` : null);
  useEffect(() => {
    if (!active) clearAssessmentDrafts({ prefix: draftScope });
    if (expired && !expiryChecked.current) {
      expiryChecked.current = true;
      resource.retry();
    }
  }, [active, expired, draftScope, resource.retry]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!jobId) return undefined;
    return pollExecution(async (signal) => assessmentJobDisplay((await phase7Read(`${url}/executions/${jobId}`, signal)).job, active && !expired), (update) => {
      setPolled((previous) => ({ ...(previous?.id === jobId ? previous : {}), id: jobId,
        ...(update.data && { job: update.data }), error: update.error, paused: update.paused }));
      if (update.data && !executionPending(update.data)) { history.retry(); resource.retry(); }
    }, { pending: true });
  }, [active, expired, jobId, pollRetry, url, history.retry, resource.retry]); // eslint-disable-line react-hooks/exhaustive-deps
  const mutation = usePhase7Mutation();
  useEffect(() => {
    if ([403, 404, 409].includes(mutation.error?.response?.status)) {
      resource.retry();
      history.retry();
      problemResource.retry();
    }
  }, [mutation.error, resource.retry, history.retry, problemResource.retry]); // eslint-disable-line react-hooks/exhaustive-deps
  const requestKey = useRef(null);
  const locked = !active || expired || resource.loading || mutation.pending || mutation.waiting || Boolean(pending) || !history.data;
  function admit(action, body) {
    const currentRemaining = remainingAt(clockAnchor(attempt.deadlineAt, resource.data.serverTime, resource.started, resource.received), performance.now());
    if (locked || currentRemaining <= 0) return;
    requestKey.current = retryKey(requestKey.current, action, body);
    void mutation.submit('post', `${url}/${action}`, body, ({ job: admitted }) => {
      requestKey.current = null;
      setNewJob(assessmentJobDisplay(admitted, true)); setViewJobId(admitted.id); history.retry();
      problemResource.retry();
    }, requestKey.current.key);
  }
  return <>
    <PageHeading title={attempt.title} description="Timed assessment workspace" />
    {active && <div className="p7-clockbar">
      <span><span className="sr-only">Time remaining </span><span className="p7-timer" aria-label="Time remaining" role="timer">{countdown(remaining)}</span></span>
      <button className="problem-button" disabled={expired || resource.loading || mutation.pending} onClick={() => setFinish(true)}>Finish assessment</button>
    </div>}
    <section className="problem-panel p7-section">
      <div className="p6-actions"><StatusBadge value={attempt.status} /><StatusBadge value={attempt.gradingMode} />
      </div>
      {attempt.gradingMode === 'simulated' && <p className="p7-notice">Simulated grading · mock judge</p>}
      {!active || expired ? <><p role="status">{expired ? 'Deadline reached. The server is reconciling your attempt.' : `Attempt ${label(attempt.status)}.`}</p>
        <Link className="button-primary" to={`${url}/result`}>View result status</Link>
        <button className="problem-button" onClick={resource.retry}>Refresh attempt status</button></>
        : <><p>Deadline: {istDate(attempt.deadlineAt)} (IST). Leaving or refreshing the page does not pause it.</p>
          {resource.loading && <p>Synchronizing attempt status…</p>}</>}
      <Link to={assessmentPath(attempt.assessmentId)} className="problem-title-link">Assessment details</Link>
    </section>
    {active && !expired && <>
      <nav className="p7-tabs" aria-label="Assessment problems">{attempt.problems.map((item) =>
        <button key={item.problemId} type="button" aria-pressed={problem?.problemId === item.problemId} onClick={() => setSelected(item.problemId)}>
          {item.order}. {item.title} · {label(item.completionIndicator)}
        </button>)}</nav>
      <DataState resource={problemResource}>{({ problem: content }) => <AssessmentEditor key={draftKey(user.id, attempt, content)}
        content={content} summary={problem} storageKey={draftKey(user.id, attempt, content)} locked={locked}
        admit={admit} />}</DataState>
      <Phase6Error error={mutation.error} localized reload={resource.retry} />
    </>}
      <Phase6Error error={history.error} localized retry={history.retry} />
      <section className="problem-panel p7-section">
        <h2>Assessment executions</h2>
        {job && job.id === jobId && <div role="status" className="p7-section">
          <StatusBadge value={job.status} /><p>{executionLabel(job.verdict)} {job.publicMessage}</p>
          {job.simulated && <p>Simulated execution</p>}
          {active && !expired && job.type === 'sample-run' && job.cases?.map((item) => <CodeBlock key={item.caseId} label={`Sample ${item.order} output`} value={item.output} />)}
        </div>}
        <Phase6Error error={pollingError} localized />
        {paused && <button className="problem-button" onClick={() => setPollRetry((n) => n + 1)}>Resume execution status</button>}
        {history.data?.items.length ? <ul className="p7-section">{history.data.items.map((item) =>
          <li key={item.id}><button className="problem-button" disabled={Boolean(pending) && item.id !== jobId} onClick={() => {
            setViewJobId(item.id); setNewJob(item); setPolled(null);
          }}>{label(item.type)} · {executionLabel(item.verdict ?? item.status)}</button></li>)}</ul> : <p>No executions yet.</p>}
      </section>
    {finish && active && !expired && <ConfirmAction action={{ title: 'Finish assessment', description: `Finishing ends your attempt permanently. ${attempt.problems.filter((item) => item.completionIndicator === 'accepted').length} of ${attempt.problems.length} problems have accepted submissions. ${pending ? 'An admitted execution is still processing. ' : ''}Unsubmitted drafts are discarded. Results follow the release policy.`, url: `${url}/finish`, body: {} }}
      onClose={() => setFinish(false)} onDone={() => { clearAssessmentDrafts({ prefix: draftScope }); navigate(`${url}/result`); }} />}
  </>;
}

function AssessmentEditor({ content, summary, storageKey, locked, admit }) {
  const [code, setCode] = useState(() => readDraft(storageKey, content.starterCode?.java ?? ''));
  const [storageError, setStorageError] = useState(false);
  const [sample, setSample] = useState(content.sampleTestCases[0]?.id ?? '');
  const [fontSize, setFontSize] = useState('14');
  const submissions = Math.min(content.submissionsRemaining, summary.submissionsRemaining);
  const runs = Math.min(content.sampleRunsRemaining, summary.sampleRunsRemaining);
  const valid = code.trim() && byteSize(code) <= 32768;
  const run = () => { if (!locked && valid && runs > 0 && sample) admit('run', { problemId: content.problemId, language: 'java', sourceCode: code, sampleCaseId: sample }); };
  const submit = () => { if (!locked && valid && submissions > 0) admit('submit', { problemId: content.problemId, language: 'java', sourceCode: code }); };
  return <div className="p7-workspace">
    <article className="problem-panel p7-section" aria-label="Assessment problem statement">
      <h2>{content.order}. {content.title}</h2><p>{content.points} points · {label(content.difficulty)}</p>
      <p className="p7-statement">{content.description}</p>
      <h3>Input format</h3><p className="p7-statement">{content.inputFormat}</p>
      <h3>Output format</h3><p className="p7-statement">{content.outputFormat}</p>
      <h3>Constraints</h3><ul>{content.constraints.map((constraint, index) => <li key={index}>{constraint}</li>)}</ul>
      <h3>Sample test cases</h3>{content.sampleTestCases.map((item) => <div key={item.id}><h4>Sample {item.order}</h4><CaseContent item={item} /></div>)}
    </article>
    <section className="problem-panel p7-section" aria-label="Java editor">
      <h2>Java editor</h2><p>{runs} sample runs left · {submissions} submissions left</p><p>Language: Java</p>
      <SelectField name="Editor font size" value={fontSize} onChange={setFontSize} options={['12', '14', '16', '18', '20']} />
      <div className="p7-editor"><Suspense fallback={<p role="status">Loading Java editor…</p>}>
        <MonacoEditor code={code} fontSize={Number(fontSize)} changeCode={(value) => {
          setCode(value); setStorageError(!saveDraft(storageKey, value));
        }} run={run} submit={submit} />
      </Suspense></div>
      {storageError && <p role="alert">Local draft storage is unavailable. Keep this page open to retain your changes.</p>}
      <SelectField name="Sample test case" value={sample} onChange={setSample} options={content.sampleTestCases.map((item) => ({ value: item.id, label: `Sample ${item.order}` }))} />
      <div className="p6-actions"><button className="problem-button" disabled={locked || !valid || !runs || !sample} onClick={run}>Run sample</button>
        <button className="button-primary" disabled={locked || !valid || !submissions} onClick={submit}>Submit solution</button></div>
      <p>{byteSize(code)} bytes · Ctrl+Enter to run · Ctrl+Shift+Enter to submit</p>
    </section>
  </div>;
}
