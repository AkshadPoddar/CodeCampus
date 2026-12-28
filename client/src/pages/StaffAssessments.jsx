import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageHeading, Phase6Error, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { ConfirmAction, DataState, Field, Leaderboard, ListPage, ResultSummary, ScopeNav, SearchField, SelectField, Table } from '../components/phase7/Phase7Ui.jsx';
import { usePhase7Mutation, usePhase7Resource } from '../hooks/usePhase7.js';
import { istDate, istInput, istInstant, metric, scopePath, withQuery } from '../utils/phase7.js';
import { label } from '../utils/phase6.js';

export function StaffAssessmentList({ role = 'coordinator', institutionId: supplied }) {
  const { institutionId: param } = useParams();
  const institutionId = supplied ?? param;
  const base = scopePath(role, institutionId);
  const [filters, setFilters] = useState({ search: '', status: '', type: '', availability: '', from: '', to: '' });
  const change = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  const query = { ...filters, search: filters.search.trim().length >= 2 ? filters.search.trim() : '', from: istInstant(filters.from), to: istInstant(filters.to) };
  return <section className="p7-section">
    <PageHeading title="Assessments" description="Manage institutional assessment records and results.">
      {role === 'coordinator' && <Link className="button-primary" to={`${base}/assessments/new`}>Create assessment</Link>}
    </PageHeading>
    <div className="problem-panel p7-grid">
      <SearchField value={filters.search} onChange={change('search')} />
      <SelectField name="Status" value={filters.status} onChange={change('status')} empty="All statuses" options={['draft', 'published', 'cancelled', 'archived']} />
      <SelectField name="Type" value={filters.type} onChange={change('type')} empty="All types" options={['timed-assessment', 'private-contest']} />
      <SelectField name="Availability" value={filters.availability} onChange={change('availability')} empty="All" options={['hidden', 'upcoming', 'available', 'closed', 'cancelled', 'archived']} />
      <Field name="Starts from (IST)"><input type="datetime-local" value={filters.from} onChange={(event) => change('from')(event.target.value)} /></Field>
      <Field name="Starts before (IST)"><input type="datetime-local" value={filters.to} onChange={(event) => change('to')(event.target.value)} /></Field>
    </div>
    <ListPage key={JSON.stringify(query)} url={`${base}/assessments`} filters={query} empty="No matching assessments.">
      {(items) => <Table caption="Institutional assessments" rows={items} columns={[
        ['Assessment', (row) => <Link className="problem-title-link" to={`${base}/assessments/${row.id}/${role === 'coordinator' ? 'edit' : 'results'}`}>{row.title}</Link>],
        ['Status', (row) => <StatusBadge value={row.status} />], ['Mode', (row) => label(row.gradingMode)],
        ['Start (IST)', (row) => istDate(row.startAt)], ['Results', (row) => <Link to={`${base}/assessments/${row.id}/results`}>Participants and results</Link>],
      ]} />}
    </ListPage>
  </section>;
}
export function CoordinatorAssessments() {
  const { institutionId } = useParams();
  return <div className="page-container phase6-page p7-page"><ScopeNav institutionId={institutionId} /><StaffAssessmentList /></div>;
}

const initialDraft = {
  title: '', description: '', instructions: '', type: 'timed-assessment', startAt: '', endAt: '', durationMinutes: 30,
  eligibility: { policy: 'institution', batchIds: [], studentIds: [] }, problems: [], participationLimit: 20,
  submissionsPerProblem: 1, sampleRunsPerProblem: 1, gradingMode: 'simulated', resultVisibility: 'after-close', leaderboardVisibility: 'hidden',
};
export function AssessmentEditor({ create = false }) {
  const { institutionId, assessmentId } = useParams();
  const base = scopePath('coordinator', institutionId);
  const resource = usePhase7Resource(create ? null : `${base}/assessments/${assessmentId}`, { interval: 0, reconcile: false });
  return <div className="page-container phase6-page p7-page">
    <ScopeNav institutionId={institutionId} /><Link to={`${base}/assessments`} className="problem-title-link">← Assessments</Link>
    {create ? <DraftForm base={base} /> : <DataState resource={resource}>{({ assessment }) => assessment.status === 'draft'
      ? <SavedDraft key={assessment.version} base={base} assessment={assessment} refresh={resource.retry} />
      : <PublishedConfiguration base={base} assessmentId={assessment.id} />}</DataState>}
  </div>;
}

function PublishedConfiguration({ base, assessmentId }) {
  const url = `${base}/assessments/${assessmentId}`;
  const resource = usePhase7Resource(url);
  const assessment = resource.data?.assessment;
  const needsSettlement = assessment?.publishedVersion != null && !assessment.finalizedAt &&
    (assessment.status === 'cancelled' || Date.parse(assessment.serverTime) >= Date.parse(assessment.endAt));
  const settlement = usePhase7Resource(needsSettlement ? `${url}/results?limit=1` : null);
  const refresh = () => { resource.retry(); settlement.retry(); };
  if ([401, 403, 404].includes(settlement.error?.response?.status)) {
    return <Phase6Error error={settlement.error} localized retry={refresh} />;
  }
  return <DataState resource={resource}>{({ assessment: current }) => <>
    <PageHeading title={current.title} description="Published assessment details" /><AssessmentDetails assessment={current} />
    <Phase6Error error={settlement.error} localized retry={settlement.retry} />
    <LifecycleActions base={base} assessment={current} refresh={refresh} serverTime={settlement.data?.serverTime}
      pendingSubmissionCount={settlement.data?.pendingSubmissionCount}
      finalizeBlocked={needsSettlement && settlement.data?.pendingSubmissionCount !== 0} />
    <Link className="button-primary" to={`${base}/assessments/${current.id}/results`}>Participants and results</Link>
  </>}</DataState>;
}

function SavedDraft({ base, assessment, refresh }) {
  const [dirty, setDirty] = useState(false);
  return <><DraftForm base={base} assessment={assessment} refresh={refresh} onDirty={() => setDirty(true)} />
    <Capacity base={base} assessment={assessment} refresh={refresh} dirty={dirty} /></>;
}
function DraftForm({ base, assessment, refresh, onDirty }) {
  const [form, setForm] = useState(() => assessment ? { ...initialDraft, ...assessment, startAt: istInput(assessment.startAt), endAt: istInput(assessment.endAt),
    title: assessment.title === 'Untitled assessment' ? '' : assessment.title, problems: assessment.draftProblems ?? [] } : initialDraft);
  const mutation = usePhase7Mutation();
  const savedCatalog = usePhase7Resource(assessment?.draftProblems?.length ? '/problems?limit=50' : null);
  const navigate = useNavigate();
  const change = (key) => (value) => { setForm((old) => ({ ...old, [key]: value })); onDirty?.(); };
  const { eligibility, problems } = form;
  const toggle = (field, id) => change('eligibility')({ ...eligibility, [field]: eligibility[field].includes(id)
    ? eligibility[field].filter((item) => item !== id) : [...eligibility[field], id] });
  const numeric = (key, name, min, max) => <Field name={name}><input type="number" min={min} max={max} value={form[key] ?? ''} onChange={(event) => change(key)(event.target.value === '' ? null : Number(event.target.value))} /></Field>;
  function save(event) {
    event.preventDefault();
    const body = { title: form.title.trim(), description: form.description, instructions: form.instructions, type: form.type,
      startAt: istInstant(form.startAt), endAt: istInstant(form.endAt), durationMinutes: form.durationMinutes, eligibility, problems: problems.map(({ problemId, points }) => ({ problemId, points })),
      participationLimit: form.participationLimit, submissionsPerProblem: form.submissionsPerProblem, sampleRunsPerProblem: form.sampleRunsPerProblem,
      gradingMode: form.gradingMode, resultVisibility: form.resultVisibility, leaderboardVisibility: form.leaderboardVisibility,
      languages: ['java'], scoringPolicy: 'full-problem-v1' };
    if (!body.title) delete body.title;
    void mutation.submit(assessment ? 'patch' : 'post', `${base}/assessments${assessment ? `/${assessment.id}` : ''}`,
      { ...body, ...(assessment && { version: assessment.version }) }, ({ assessment: saved }) => {
        if (assessment) refresh(); else navigate(`${base}/assessments/${saved.id}/edit`);
      });
  }
  return <section className="problem-panel p7-section">
    <PageHeading title={assessment ? `Edit ${assessment.title}` : 'Create assessment'} description="Save a draft before checking publication capacity. Schedule times in IST." />
    <form className="p7-form" onSubmit={save}>
      <Field name="Title"><input maxLength={120} minLength={2} value={form.title} onChange={(event) => change('title')(event.target.value)} /></Field>
      <Field name="Description"><textarea maxLength={2000} value={form.description} onChange={(event) => change('description')(event.target.value)} /></Field>
      <Field name="Instructions"><textarea maxLength={4000} value={form.instructions} onChange={(event) => change('instructions')(event.target.value)} /></Field>
      <div className="p7-grid">
        <SelectField name="Type" value={form.type} onChange={change('type')} options={['timed-assessment', 'private-contest']} />
        <Field name="Start (IST)"><input type="datetime-local" value={form.startAt} onChange={(event) => change('startAt')(event.target.value)} /></Field>
        <Field name="End (IST)"><input type="datetime-local" value={form.endAt} onChange={(event) => change('endAt')(event.target.value)} /></Field>
        {numeric('durationMinutes', 'Duration (minutes)', 5, 180)}{numeric('participationLimit', 'Participation limit', 1, 20)}
        {numeric('submissionsPerProblem', 'Submissions per problem', 1, 3)}{numeric('sampleRunsPerProblem', 'Sample runs per problem', 0, 2)}
        <SelectField name="Grading mode" value={form.gradingMode} onChange={change('gradingMode')} options={['simulated', 'output-based-practice', 'verified']} />
        <SelectField name="Result visibility" value={form.resultVisibility} onChange={change('resultVisibility')} options={['after-close', 'manual-release']} />
        <SelectField name="Leaderboard visibility" value={form.leaderboardVisibility} onChange={change('leaderboardVisibility')} options={['hidden', 'after-close', 'after-release']} />
      </div>
      <p>Language: Java · Scoring: full problem points · Live grading requires the existing server capacity and confirmation gates.</p>
      <fieldset><legend>Eligibility</legend>
        <SelectField name="Eligibility policy" value={eligibility.policy} onChange={(policy) => change('eligibility')({ policy, batchIds: [], studentIds: [] })} options={['institution', 'batches', 'students']} />
        {eligibility.policy === 'batches' && <ReferencePicker url={`${base}/batches`} filters={{ status: 'active' }} selected={eligibility.batchIds} toggle={(id) => toggle('batchIds', id)} max={10} />}
        {eligibility.policy === 'students' && <ReferencePicker url={`${base}/students`} selected={eligibility.studentIds} toggle={(id) => toggle('studentIds', id)} max={20} />}
      </fieldset>
      <fieldset><legend>Ordered problems</legend>
        <p>Maximum score: {problems.reduce((total, item) => total + item.points, 0)} points</p>
        {problems.map((item, index) => <div className="p7-grid" key={item.problemId}>
          <p>{index + 1}. {item.title ?? savedCatalog.data?.items.find((entry) => entry.id === item.problemId)?.title ?? item.problemId}</p>
          <Field name={`Points for problem ${index + 1}`}><input required type="number" min={1} max={1000} value={item.points} onChange={(event) => change('problems')(problems.map((row, position) => position === index ? { ...row, points: Number(event.target.value) } : row))} /></Field>
          <div className="p6-actions"><button type="button" className="problem-button" disabled={index === 0} onClick={() => {
            const next = [...problems]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; change('problems')(next);
          }}>Move up</button><button className="problem-button" type="button" onClick={() => change('problems')(problems.filter((row) => row.problemId !== item.problemId))}>Remove</button></div>
        </div>)}
        <ProblemPicker problems={problems} onAdd={(item) => change('problems')([...problems, { problemId: item.id, points: 100, title: item.title }])} />
      </fieldset>
      <Phase6Error error={mutation.error} localized reload={refresh} />
      <button className="button-primary" disabled={mutation.pending || mutation.waiting}>Save draft</button>
    </form>
  </section>;
}
function ReferencePicker({ url, filters, selected, toggle, max }) {
  const [search, setSearch] = useState('');
  const query = { ...filters, search: search.trim().length >= 2 ? search.trim() : '' };
  return <><SearchField name="Search eligible records" value={search} onChange={setSearch} />
    <p>{selected.length} selected (maximum {max})</p>
    <ListPage key={JSON.stringify(query)} url={url} filters={query}>{(items) => <div className="p7-section">{items.map((row) => {
      const id = row.studentId ?? row.id;
      return <label className="p7-checkbox" key={id}><input type="checkbox" checked={selected.includes(id)} disabled={!selected.includes(id) && selected.length >= max} onChange={() => toggle(id)} />{row.displayName ?? row.name}</label>;
    })}</div>}</ListPage></>;
}
function ProblemPicker({ problems, onAdd }) {
  const [search, setSearch] = useState('');
  return <><SearchField name="Search published problems" value={search} onChange={setSearch} />
    <ListPage key={search} url="/problems" filters={{ search: search.trim().length >= 2 ? search.trim() : '' }}>
      {(items) => <Table caption="Published problem catalog" rows={items} columns={[
        ['Problem', (row) => <>{row.title} · {label(row.difficulty)}</>],
        ['Add', (row) => <button type="button" className="problem-button" disabled={problems.length >= 5 || problems.some((item) => item.problemId === row.id)} onClick={() => onAdd(row)}>Add {row.title}</button>],
      ]} />}
    </ListPage></>;
}
function Capacity({ base, assessment, refresh, dirty }) {
  const url = `${base}/assessments/${assessment.id}`;
  const resource = usePhase7Resource(`${url}/capacity`);
  const [action, setAction] = useState(null);
  return <section className="problem-panel p7-section"><h2>Publication capacity</h2>
    <DataState resource={resource}>{(data) => <><p>{data.canPublish ? 'The saved draft can be published.' : 'Resolve the configuration or capacity issues before publishing.'}</p>
      {data.configurationErrors?.map((issue, index) => <p key={index}>{issue.field}: {issue.message}</p>)}
      {data.capacity && <><dl className="p7-metrics">{['eligibleCount', 'perStudentWorstCredits', 'totalRequiredCredits', 'applicationAvailable', 'minimumStudentAvailable'].map((key) =>
        <div key={key}><dt>{label(key.replace(/([A-Z])/g, ' $1'))}</dt><dd>{metric(data.capacity[key])}</dd></div>)}</dl>
        {data.capacity.blockers?.map((item, index) => <p key={index}>{typeof item === 'string' ? label(item) : item.message ?? label(item.code)}</p>)}</>}
      {dirty && <p role="status">Save your draft changes before publishing.</p>}
      <button className="button-primary" disabled={!data.canPublish || dirty} onClick={() => setAction({ title: 'Publish assessment', description: 'Publish the saved version, freeze problem revisions and eligibility, and reserve assessment capacity.', url: `${url}/publish`, body: { version: assessment.version } })}>Publish assessment</button>
      <button className="problem-button" onClick={resource.retry}>Refresh capacity</button>
    </>}</DataState>
    <LifecycleActions base={base} assessment={assessment} refresh={refresh} />
    {action && <ConfirmAction action={action} onClose={() => setAction(null)} onDone={() => { setAction(null); refresh(); }} />}
  </section>;
}
function AssessmentDetails({ assessment }) {
  return <section className="problem-panel p7-section"><div className="p6-actions"><StatusBadge value={assessment.status} /><StatusBadge value={assessment.gradingMode} /></div>
    <p>{assessment.description}</p><p className="p7-statement">{assessment.instructions}</p>
    <dl className="p7-metrics"><div><dt>Start (IST)</dt><dd>{istDate(assessment.startAt)}</dd></div><div><dt>End (IST)</dt><dd>{istDate(assessment.endAt)}</dd></div>
      <div><dt>Eligible students</dt><dd>{assessment.eligibleCount ?? 'Not published'}</dd></div><div><dt>Maximum score</dt><dd>{assessment.maximumScore}</dd></div></dl>
    <p>Results: {label(assessment.resultVisibility)} · Leaderboard: {label(assessment.leaderboardVisibility)} · Version {assessment.version}</p>
    <Table caption="Frozen problems" rows={assessment.problems ?? []} columns={[
      ['Order', (row) => row.order], ['Problem', (row) => row.title], ['Revision', (row) => row.revision], ['Points', (row) => row.points],
    ]} />
  </section>;
}
function LifecycleActions({ base, assessment, refresh, serverTime, pendingSubmissionCount, finalizeBlocked = false }) {
  const [action, setAction] = useState(null);
  const url = `${base}/assessments/${assessment.id}`;
  const ended = Math.max(Date.parse(assessment.serverTime), Date.parse(serverTime ?? assessment.serverTime)) >= Date.parse(assessment.endAt);
  const published = assessment.publishedVersion != null;
  const finalized = Boolean(assessment.finalizedAt);
  function open(name, description, reason = false) {
    setAction({ title: label(name), description, url: `${url}/${name}`, body: { version: assessment.version }, reason });
  }
  const canCancel = assessment.status === 'published' && !ended;
  const canFinalize = published && !finalized && (ended || assessment.status === 'cancelled') && !finalizeBlocked && !(pendingSubmissionCount > 0);
  const canArchive = assessment.status === 'draft' || (published && finalized && assessment.status !== 'archived' && (ended || assessment.status === 'cancelled'));
  const canRelease = finalized && (assessment.resultVisibility === 'manual-release' || assessment.leaderboardVisibility === 'after-release') && !assessment.releasedAt;
  const permitted = { cancel: canCancel, finalize: canFinalize, archive: canArchive, 'release-results': canRelease };
  return <div className="p7-section"><div className="p6-actions">
    {assessment.status === 'published' && !ended && <button className="problem-button" onClick={() => open('cancel', 'Cancel this published assessment and end participation.', true)}>Cancel assessment</button>}
    {(assessment.status === 'draft' || (published && finalized && assessment.status !== 'archived' && (ended || assessment.status === 'cancelled'))) &&
      <button className="problem-button" onClick={() => open('archive', 'Archive this assessment record.', true)}>Archive assessment</button>}
    {published && !finalized && (ended || assessment.status === 'cancelled') && <button className="button-primary" disabled={!canFinalize} onClick={() => open('finalize', 'Finalize immutable results after all admitted submissions settle.')}>Finalize results</button>}
    {finalized && (assessment.resultVisibility === 'manual-release' || assessment.leaderboardVisibility === 'after-release') && !assessment.releasedAt &&
      <button className="button-primary" onClick={() => open('release-results', 'Release finalized results according to the assessment policy.')}>Release results</button>}
  </div>{action && permitted[action.url.split('/').at(-1)] && action.body.version === assessment.version && <ConfirmAction action={action} onClose={() => setAction(null)} onReload={() => { setAction(null); refresh(); }} onDone={() => { setAction(null); refresh(); }} />}</div>;
}

export function StaffResults({ role = 'coordinator' }) {
  const { institutionId, assessmentId } = useParams();
  const base = scopePath(role, institutionId);
  const url = `${base}/assessments/${assessmentId}`;
  const assessment = usePhase7Resource(url);
  return <div className="page-container phase6-page p7-page">
    <ScopeNav role={role} institutionId={institutionId} />
    <DataState resource={assessment}>{({ assessment: item }) => <>
      <PageHeading title={item.title} description="Participant monitoring and assessment results" />
      <AssessmentDetails assessment={item} />
      {role === 'coordinator' && <Link className="problem-button" to={`${url}/edit`}>Assessment configuration</Link>}
      <ResultsContent key={item.version} base={base} url={url} assessment={item} refresh={assessment.retry} />
    </>}</DataState>
  </div>;
}
function ResultsContent({ base, url, assessment, refresh }) {
  const [tab, setTab] = useState('participants');
  const [filter, setFilter] = useState('');
  const [attemptFilter, setAttemptFilter] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(null);
  const resource = usePhase7Resource(assessment.publishedVersion != null ? withQuery(`${url}/${tab}`, {
    page, limit: 20, ...(tab === 'participants' && { status: filter }), ...(tab === 'results' && { evidenceStatus: filter, attemptStatus: attemptFilter }),
  }) : null, { interval: 15000, reconcile: true });
  return <section className="problem-panel p7-section">
    <LifecycleActions base={base} assessment={assessment} refresh={refresh} serverTime={resource.data?.serverTime} pendingSubmissionCount={resource.data?.pendingSubmissionCount} />
    {assessment.publishedVersion == null ? <p>Publish an assessment before monitoring participants or results.</p> : <>
      <nav className="p7-tabs" aria-label="Assessment monitoring">{['participants', 'results', 'leaderboard'].map((name) =>
        <button key={name} type="button" aria-pressed={tab === name} onClick={() => { setTab(name); setFilter(''); setAttemptFilter(''); setPage(1); setExpanded(null); }}>{label(name)}</button>)}</nav>
      {tab !== 'leaderboard' && <SelectField name={tab === 'participants' ? 'Participant status' : 'Evidence status'} value={filter} onChange={(value) => { setFilter(value); setPage(1); }} empty="All" options={tab === 'participants' ? ['not-started', 'in-progress', 'submitted', 'expired', 'cancelled', 'withdrawn'] : ['pending', 'assessable', 'incomplete', 'no-evidence', 'cancelled']} />}
      {tab === 'results' && <SelectField name="Attempt status" value={attemptFilter} onChange={(value) => { setAttemptFilter(value); setPage(1); }} empty="All" options={['in-progress', 'submitted', 'expired', 'cancelled']} />}
      <DataState resource={resource}>{(data) => <>
        {data.resultStatus && <StatusBadge value={data.resultStatus} />}
        {data.pendingSubmissionCount != null && <p>Pending submissions: {data.pendingSubmissionCount}</p>}
        {tab === 'participants' && <Table caption="Participants" rows={data.items} columns={[
          ['Name', (row) => row.displayName], ['Eligibility', (row) => <StatusBadge value={row.eligibilityStatus} />],
          ['Attempt', (row) => <StatusBadge value={row.attemptStatus ?? 'not-started'} />],
          ['Withdrawn (IST)', (row) => row.withdrawnAt ? istDate(row.withdrawnAt) : '—'],
        ]} />}
        {tab === 'results' && <><Table caption="Results" rows={data.items} columns={[
          ['Name', (row) => row.displayName], ['Evidence', (row) => <StatusBadge value={row.evidenceStatus} />],
          ['Score', (row) => metric(row.totalScore)], ['Rank', (row) => row.rank ?? 'Unranked'],
          ['Detail', (row) => <button className="problem-button" onClick={() => setExpanded(row.attemptId)}>View {row.displayName}</button>],
        ]} />{data.items.find((row) => row.attemptId === expanded) && <ResultSummary result={data.items.find((row) => row.attemptId === expanded)} />}</>}
        {tab === 'leaderboard' && <Leaderboard data={data} />}
        <div className="p6-actions"><button className="problem-button" disabled={!data.pagination?.hasPreviousPage} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {Math.max(1, data.pagination?.totalPages ?? 1)}</span><button className="problem-button" disabled={!data.pagination?.hasNextPage} onClick={() => setPage(page + 1)}>Next</button></div>
      </>}</DataState>
    </>}
  </section>;
}
