import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Play, RotateCcw, Send } from 'lucide-react';
import { useCodeDraft } from '../../hooks/useCodeDraft.js';
import { useExecutionPolling } from '../../hooks/useExecutionPolling.js';
import { useProblemResource } from '../../hooks/useProblemRequest.js';
import { byteSize, executionPending, requestExecution, retryKey, runUrl, submissionUrl } from '../../services/judgeService.js';
import { CaseContent } from '../problems/ProblemContent.jsx';
import { ProblemError } from '../problems/ProblemUi.jsx';
import { ExecutionResult } from './ExecutionResult.jsx';
import { deferredComponent } from '../deferredComponent.js';

function EditorFallback({ code, changeCode }) {
  return <>
    <p role="alert">Monaco could not load. You can continue editing here.</p>
    <textarea aria-label="Java source code" className="judge-source-fallback" value={code} onChange={(event) => changeCode(event.target.value)} />
  </>;
}

function EditorLoading() {
  return <p role="status" className="judge-editor-state">Loading Java editor…</p>;
}

const MonacoEditor = deferredComponent(() => import('./MonacoEditor.jsx')
  .catch(() => ({ default: EditorFallback })), EditorLoading);

export function JudgeCredits({ credits, live, runCost, submissionCost }) {
  return <section className="judge-credits" aria-label="Execution credits">
    <dl className="judge-stats">
      {live && <div><dt>JDoodle remaining (reported)</dt><dd>{credits.providerRemaining ?? 'Awaiting usage check'}</dd></div>}
      <div><dt>CodeCampus available</dt><dd>{credits.applicationRemaining}</dd></div>
      <div><dt>Your student credits</dt><dd>{credits.studentRemaining}</dd></div>
    </dl>
    <p>Run Code uses up to {runCost} {runCost === 1 ? 'credit' : 'credits'}.
      {submissionCost != null && <> Submit Code reserves {submissionCost} {submissionCost === 1 ? 'credit' : 'credits'}.</>}
    </p>
  </section>;
}

export function CodingWorkspace({ problem, draftKey }) {
  const judge = useProblemResource(`/judge/status?slug=${encodeURIComponent(problem.slug)}`);
  const refreshJudge = judge.retry;
  const starter = problem.starterCode.java;
  const { code, changeCode, replaceCode } = useCodeDraft(draftKey, starter);
  const [fontSize, setFontSize] = useState(14);
  const [selectedSample, setSelectedSample] = useState(problem.sampleTestCases[0]?.id ?? '');
  const [stdin, setStdin] = useState('');
  const [tab, setTab] = useState('sample');
  const [mode, setMode] = useState('sample');
  const [initial, setInitial] = useState(null);
  const [sending, setSending] = useState(null);
  const [error, setError] = useState(null);
  const request = useRef(null);
  const retry = useRef(null);
  const [search, setSearch] = useSearchParams();
  const sourceId = /^[a-f\d]{24}$/i.test(search.get('submission') ?? '') ? search.get('submission') : null;
  const oldSubmission = useProblemResource(sourceId ? submissionUrl(sourceId) : null);
  const target = initial?.submissionId ? submissionUrl(initial.submissionId) : initial?.runId ? runUrl(initial.runId) : null;
  const polling = useExecutionPolling(target, initial);
  const jobPending = executionPending(polling.job);
  const active = Boolean(sending || (jobPending && polling.error?.response?.status !== 404));
  const credits = error?.response?.data?.credits ?? judge.data?.credits;
  const maxSource = judge.data?.maxSourceBytes ?? 32768;
  const maxStdin = judge.data?.maxStdinBytes ?? 16384;
  const tooMuchSource = byteSize(code) > maxSource;
  const tooMuchInput = byteSize(stdin) > maxStdin;
  const disabled = !judge.data?.available || active || !code.trim() || tooMuchSource;
  const runDisabled = disabled || (mode === 'custom' ? tooMuchInput : !selectedSample);
  const sample = problem.sampleTestCases.find((item) => item.id === selectedSample);
  const retryAt = error?.response?.data?.retryAt;
  const queueError = ['ECONNABORTED', 'ETIMEDOUT'].includes(error?.code)
    ? 'The queue request timed out. Retry the same action here with the same code and input to recover its status.'
    : 'CodeCampus could not confirm your request. Retry the same action here with the same code and input to recover its status.';

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (target) refreshJudge();
  }, [target, jobPending, refreshJudge]);

  function closeImport() {
    setSearch((previous) => { previous.delete('submission'); return previous; }, { replace: true });
  }

  async function execute(action) {
    if (request.current || (action === 'run' ? runDisabled : disabled)) return;
    const body = { language: 'java', sourceCode: code };
    if (action === 'run') {
      body.mode = mode;
      if (mode === 'custom') body.stdin = stdin;
      else if (mode === 'sample') body.sampleCaseId = selectedSample;
    }
    const requestKey = retryKey(retry.current, action, body);
    const controller = new AbortController();
    request.current = controller;
    setSending(action);
    setError(null);
    try {
      const job = await requestExecution(problem.slug, action, body, requestKey.key, controller.signal);
      if (controller.signal.aborted) return;
      retry.current = null;
      setInitial(job);
      setTab('results');
    } catch (failure) {
      if (controller.signal.aborted) return;
      retry.current = !failure.response || failure.response.status >= 500 ? requestKey : null;
      setError(failure);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSending(null);
    }
  }

  return <section aria-label="Coding workspace" className="problem-panel judge-workspace">
    <div className="judge-toolbar">
      <label>Language <select aria-label="Language" defaultValue="java"><option value="java">Java</option></select></label>
      <label>Font size <select value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))}>
        {[12, 14, 16, 18, 20].map((size) => <option key={size}>{size}</option>)}
      </select></label>
      <button type="button" className="problem-button" disabled={code === starter} onClick={() => replaceCode(starter)}>
        <RotateCcw size={15} aria-hidden="true" /> Reset code
      </button>
    </div>
    {sourceId && <div className="auth-message">
      {oldSubmission.error && <ProblemError error={oldSubmission.error} retry={oldSubmission.retry} />}
      {oldSubmission.data?.problemSlug === problem.slug && <button className="problem-link" type="button" onClick={() => {
        if (replaceCode(oldSubmission.data.sourceCode)) closeImport();
      }}>Replace editor contents with submitted code</button>}
      {oldSubmission.data && oldSubmission.data.problemSlug !== problem.slug && <p>This submission belongs to a different problem.</p>}
      {!oldSubmission.data && !oldSubmission.error && <p role="status">Loading submitted code…</p>}
      <button className="problem-link" type="button" onClick={closeImport}>Dismiss</button>
    </div>}
    <div className="judge-editor">
      <MonacoEditor code={code} fontSize={fontSize} changeCode={changeCode}
        run={() => void execute('run')} submit={() => void execute('submit')} />
    </div>
    <div className="judge-inline judge-actions">
      <button className="problem-button" type="button" disabled={runDisabled} onClick={() => void execute('run')}>
        <Play size={16} aria-hidden="true" />{sending === 'run' ? 'Queueing run…' : 'Run Code'}
      </button>
      <button className="button-primary" type="button" disabled={disabled} onClick={() => void execute('submit')}>
        <Send size={16} aria-hidden="true" />{sending === 'submit' ? 'Queueing submission…' : 'Submit Code'}
      </button>
      <Link className="problem-link" to={`/submissions?slug=${encodeURIComponent(problem.slug)}`}>Submissions</Link>
    </div>
    {judge.data?.executionMode === 'mock' && <p className="judge-notice">Mock judge · simulated results</p>}
    {judge.data?.executionMode === 'live' && <p className="judge-notice">
      JDoodle submissions earn practice credit when every required output matches. Execution verification is reported separately.
    </p>}
    {judge.data?.publicMessage && <p className="judge-notice" role="status">Judge unavailable. {judge.data.publicMessage}</p>}
    {credits && <JudgeCredits credits={credits} live={judge.data?.executionMode === 'live'}
      runCost={mode === 'all_samples' ? problem.sampleTestCases.length : 1}
      submissionCost={judge.data?.submissionCredits} />}
    <ProblemError error={judge.error} retry={judge.retry} />
    <ProblemError error={error} fallback={queueError} />
    {retryAt && <p>Try after <time dateTime={retryAt}>{new Date(retryAt).toLocaleString()}</time>.</p>}
    {tooMuchSource && <p role="alert">Source code exceeds {maxSource} UTF-8 bytes.</p>}
    <div className="judge-tabs" aria-label="Test and result views">
      {[
        ['sample', 'Sample Test Cases'], ['custom', 'Custom Input'], ['results', 'Results'],
      ].map(([id, label]) => <button key={id} className="problem-button" type="button" aria-pressed={tab === id}
        onClick={() => { setTab(id); if (id !== 'results') setMode(id); }}>{label}</button>)}
    </div>
    {tab === 'sample' && <div className="judge-tab-content">
      <label>Run against <select value={mode === 'all_samples' ? 'all' : selectedSample} onChange={(event) => {
        if (event.target.value === 'all') setMode('all_samples');
        else { setSelectedSample(event.target.value); setMode('sample'); }
      }}>
        {!problem.sampleTestCases.length && <option value="">No samples available</option>}
        {problem.sampleTestCases.map((item, index) => <option key={item.id} value={item.id}>Sample {index + 1}</option>)}
        {problem.sampleTestCases.length > 1 && problem.sampleTestCases.length <= (judge.data?.maxSampleCases ?? 0)
          && <option value="all">All samples</option>}
      </select></label>
      {mode !== 'all_samples' && sample && <CaseContent item={sample} />}
    </div>}
    {tab === 'custom' && <div className="judge-tab-content">
      <label htmlFor="judge-stdin">Standard input</label>
      <textarea id="judge-stdin" rows={4} value={stdin} onChange={(event) => setStdin(event.target.value)} />
      {tooMuchInput && <p role="alert">Custom input exceeds {maxStdin} UTF-8 bytes.</p>}
    </div>}
    {tab === 'results' && <ExecutionResult polling={polling} workspace />}
  </section>;
}
