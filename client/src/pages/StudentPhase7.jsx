import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageHeading, Phase6Error, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { ConfirmAction, DataState, Field, Leaderboard, ListPage, ResultSummary, SelectField } from '../components/phase7/Phase7Ui.jsx';
import { usePhase7Mutation, usePhase7Resource } from '../hooks/usePhase7.js';
import { assessmentPath, attemptPath, clearTerminalAttemptDraft, istDate, withQuery } from '../utils/phase7.js';
import { useAuth } from '../hooks/useAuth.js';
import { label } from '../utils/phase6.js';

function TerminalDraftCleanup({ attempt }) {
  const { user } = useAuth();
  useEffect(() => { clearTerminalAttemptDraft(user.id, attempt); }, [user.id, attempt]);
  return null;
}

export function StudentInstitutions() {
  const [reference, setReference] = useState('');
  const [status, setStatus] = useState('');
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const mutation = usePhase7Mutation();
  return <div className="page-container phase6-page p7-page">
    <PageHeading title="My institutions" description="Request institutional membership and see your approved batches." />
    <section className="problem-panel p7-section">
      <h2>Request membership</h2>
      <form className="p7-form" onSubmit={(event) => {
        event.preventDefault();
        void mutation.submit('post', '/student/institutions/membership-requests', { reference: reference.trim() }, () => {
          setNotice('Membership request recorded. Check its status below.'); setReference(''); setRevision((n) => n + 1);
        });
      }}>
        <Field name="Institution reference"><input required value={reference} onChange={(event) => setReference(event.target.value)} /></Field>
        <p>By requesting membership you consent to authorized institution staff viewing your institutional participation and placement analytics while your membership is approved.</p>
        <Phase6Error error={mutation.error} localized />
        {notice && <p role="status">{notice}</p>}
        <button className="button-primary" disabled={mutation.pending || mutation.waiting || !reference.trim()}>Request membership</button>
      </form>
    </section>
    <SelectField name="Membership status" value={status} onChange={setStatus} empty="All statuses" options={['pending', 'approved', 'rejected', 'revoked']} />
    <ListPage key={`${status}:${revision}`} url="/student/institutions" filters={{ status }} empty="You have no matching institution memberships.">
      {(items) => <div className="p7-grid">{items.map((row) => <article key={row.id} className="problem-panel p7-section">
        <h2>{row.institution.name}</h2><div className="p6-actions"><StatusBadge value={row.status} /><StatusBadge value={row.institution.status} /></div>
        <p>Reference: {row.institution.reference}</p>
        {row.status === 'approved' && <><StudentBatches institutionId={row.institution.id} /><Link className="problem-button" to={`/student/assessments?institutionId=${row.institution.id}`}>View assessments</Link></>}
        {row.reason && <p>{row.reason}</p>}
      </article>)}</div>}
    </ListPage>
  </div>;
}
function StudentBatches({ institutionId }) {
  const [open, setOpen] = useState(false);
  return <><button className="problem-button" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>My batches</button>
    {open && <ListPage url={`/student/institutions/${institutionId}/batches`} empty="No active batches.">
      {(items) => <ul>{items.map((batch) => <li key={batch.id}>{batch.name}</li>)}</ul>}
    </ListPage>}</>;
}

export function StudentAssessments() {
  const [params] = useSearchParams();
  const initialInstitution = params.get('institutionId') ?? '';
  const [filters, setFilters] = useState({ institutionId: initialInstitution, availability: '', type: '' });
  const institutions = usePhase7Resource('/student/institutions?limit=25');
  const change = (key) => (value) => setFilters((previous) => ({ ...previous, [key]: value }));
  return <div className="page-container phase6-page p7-page">
    <PageHeading title="Assessments" description="Discover institutional assessments and private contests." />
    <div className="problem-panel p7-grid">
      <SelectField name="Availability" value={filters.availability} onChange={change('availability')} empty="All" options={['upcoming', 'available', 'ongoing', 'completed', 'cancelled', 'closed']} />
      <SelectField name="Type" value={filters.type} onChange={change('type')} empty="All types" options={['timed-assessment', 'private-contest']} />
      <SelectField name="Institution" value={filters.institutionId} onChange={change('institutionId')} empty="All institutions" options={(institutions.data?.items ?? []).map((row) => ({ value: row.institution.id, label: row.institution.name }))} />
    </div>
    <Phase6Error error={institutions.error} localized retry={institutions.retry} />
    <ListPage key={JSON.stringify(filters)} url="/student/assessments" filters={filters} empty="No assessments match your filters.">
      {(items) => <div className="p7-grid">{items.map((item) => <article key={item.id} className="problem-panel p7-section">
        <TerminalDraftCleanup attempt={item.attempt} />
        <div className="p6-actions"><StatusBadge value={item.availability} /><StatusBadge value={item.gradingMode} /></div>
        <h2><Link className="problem-title-link" to={assessmentPath(item.id)}>{item.title}</Link></h2>
        <p>{institutions.data?.items.find((row) => row.institution.id === item.institutionId)?.institution.name ?? 'Institutional assessment'}</p>
        <p>{item.description}</p>
        <p>{label(item.type)} · {item.durationMinutes} minutes · {item.problemCount} problems · {item.maximumScore} points</p>
        <p>{istDate(item.startAt)} – {istDate(item.endAt)} (IST)</p>
        <p>{item.eligibility?.eligible ? 'Eligible' : label(item.eligibility?.reason ?? 'Not eligible')}</p>
        <div className="p6-actions">{item.attempt && <StatusBadge value={item.attempt.status} />}<span>Results: {label(item.resultStatus)}</span></div>
        <Link className="problem-button" to={assessmentPath(item.id)}>View assessment</Link>
      </article>)}</div>}
    </ListPage>
  </div>;
}

export function StudentAssessmentDetail() {
  const { assessmentId } = useParams();
  const url = assessmentPath(assessmentId);
  const resource = usePhase7Resource(url, { reconcile: true, interval: 15000 });
  const [action, setAction] = useState(null);
  const navigate = useNavigate();
  return <div className="page-container phase6-page p7-page">
    <Link className="problem-title-link" to="/student/assessments">← Assessments</Link>
    <DataState resource={resource}>{({ assessment: item }) => <>
      <TerminalDraftCleanup attempt={item.attempt} />
      <PageHeading title={item.title} description={item.description} />
      <section className="problem-panel p7-section">
        <div className="p6-actions"><StatusBadge value={item.availability} /><StatusBadge value={item.gradingMode} /><StatusBadge value={item.type} /></div>
        <dl className="p7-metrics"><div><dt>Starts (IST)</dt><dd>{istDate(item.startAt)}</dd></div><div><dt>Ends (IST)</dt><dd>{istDate(item.endAt)}</dd></div>
          <div><dt>Duration</dt><dd>{item.durationMinutes} minutes</dd></div><div><dt>Maximum score</dt><dd>{item.maximumScore}</dd></div>
          <div><dt>Problems</dt><dd>{item.problemCount}</dd></div><div><dt>Language</dt><dd>Java</dd></div></dl>
        <h2>Instructions</h2><p className="p7-statement">{item.instructions || 'No additional instructions.'}</p>
        <p>{item.submissionsPerProblem} submissions and {item.sampleRunsPerProblem} sample runs per problem. Scoring: {label(item.scoringPolicy)}.</p>
        <p>Results: {label(item.resultVisibility)} · Leaderboard: {label(item.leaderboardVisibility)}</p>
        <p>{item.resultAvailable ? 'Your result is available.' : `Result status: ${label(item.resultStatus)}`}</p>
        {item.gradingMode === 'simulated' && <p className="p7-notice">Simulated assessment. Results use the mock judge and are not verified execution evidence.</p>}
        <p role="status">{item.eligibility?.eligible ? 'You are eligible.' : `Eligibility: ${label(item.eligibility?.reason ?? 'Not eligible')}`}</p>
        <div className="p6-actions">
          {item.eligibility?.eligible && !item.attempt && item.availability === 'available' && <button className="button-primary" onClick={() => setAction({ title: 'Start assessment', description: 'Your deadline is set by the server when you start. The timer continues if you leave the page.', url: `${url}/start`, body: {} })}>Start assessment</button>}
          {item.attempt?.status === 'in-progress' && item.eligibility?.eligible && <Link className="button-primary" to={attemptPath(item.attempt.id)}>Resume assessment</Link>}
          {item.attempt && item.attempt.status !== 'in-progress' && <Link className="button-primary" to={`${attemptPath(item.attempt.id)}/result`}>View result status</Link>}
          {item.resultAvailable && item.eligibility?.eligible && item.leaderboardVisibility !== 'hidden' && <BoardLink url={url} />}
        </div>
      </section>
    </>}</DataState>
    {action && !resource.error && resource.data?.assessment?.eligibility?.eligible && !resource.data.assessment.attempt && resource.data.assessment.availability === 'available' && <ConfirmAction action={action} onClose={() => setAction(null)} onDone={({ attempt }) => navigate(attemptPath(attempt.id))} />}
  </div>;
}
function BoardLink({ url }) {
  const resource = usePhase7Resource(withQuery(`${url}/leaderboard`, { limit: 1 }));
  return resource.data ? <Link className="problem-button" to={`${url}/leaderboard`}>Leaderboard</Link> : null;
}

export function StudentResult() {
  const { attemptId } = useParams();
  const resource = usePhase7Resource(`${attemptPath(attemptId)}/result`, { reconcile: true, interval: 15000 });
  const attempt = usePhase7Resource(attemptPath(attemptId), { interval: 0, reconcile: true });
  return <div className="page-container phase6-page p7-page">
    <PageHeading title="Assessment result" description="Your result is available when the assessment release policy permits." />
    <Link className="problem-title-link" to="/student/assessments">← Assessments</Link>
    {attempt.data && <TerminalDraftCleanup attempt={attempt.data.attempt} />}
    <DataState resource={resource}>{(data) => data.available ? <>
      <h2>{data.result.title}</h2><ResultSummary result={data.result} />
      <Link className="problem-button" to={assessmentPath(data.result.assessmentId)}>Assessment details</Link>
    </> : <section className="problem-panel p7-section"><StatusBadge value={data.resultStatus} /><p role="status">Results are not available yet.</p>
      <button className="problem-button" onClick={resource.retry}>Check result status</button>
      <Link className="problem-button" to={attemptPath(attemptId)}>View attempt status</Link></section>}</DataState>
  </div>;
}
export function StudentLeaderboard() {
  const { assessmentId } = useParams();
  return <div className="page-container phase6-page p7-page">
    <PageHeading title="Assessment leaderboard" description="Ranked results according to the institutional release policy." />
    <Link className="problem-title-link" to={assessmentPath(assessmentId)}>← Assessment details</Link>
    <ListPage renderEmpty url={`${assessmentPath(assessmentId)}/leaderboard`}>{(_items, _resource, data) => <Leaderboard data={data} />}</ListPage>
  </div>;
}
