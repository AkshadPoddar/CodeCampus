import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeading, PaginationControls, Phase6Error } from '../components/phase6/Phase6Ui.jsx';
import { LazyVerdictChart } from '../components/analytics/LazyAnalyticsCharts.jsx';
import { DataState, Field, SelectField, Table } from '../components/phase7/Phase7Ui.jsx';
import { usePhase7Resource } from '../hooks/usePhase7.js';
import { istDate, istInstant, metric, scopePath, withQuery } from '../utils/phase7.js';
import { label } from '../utils/phase6.js';

const modes = ['simulated', 'output-based-practice', 'verified'];
const tabs = ['overview', 'topics', 'difficulty', 'readiness', 'assessments', 'batches'];
const heading = (key) => label(key.replace(/([A-Z])/g, ' $1'));
function Metrics({ data, fields }) {
  return <dl className="p7-metrics">{fields.map((key) => <div key={key}><dt>{heading(key)}</dt><dd>{metric(data[key])}</dd></div>)}</dl>;
}
function ReadinessDistribution({ rows, chart = true }) {
  const colors = ['#91d3a3', '#6fa989', '#e6c582', '#8da9a0', '#829086'];
  return <section className="p7-section"><h3>Readiness distribution</h3>
    <p>This indicator reflects CodeCampus practice evidence. It does not predict hiring outcomes.</p>
    {chart && rows?.some((row) => row.count > 0) && <LazyVerdictChart distribution={rows.map((row, index) => ({
      verdict: row.band, label: label(row.band), count: row.count, color: colors[index % colors.length],
    }))} />}
    <Table caption="Readiness bands" rows={rows ?? []} columns={[
      ['Band', (row) => label(row.band)], ['Students', (row) => metric(row.count)],
    ]} />
  </section>;
}
const counts = ['eligibleCount', 'startedCount', 'submittedCount', 'expiredCount', 'cancelledCount', 'withdrawnCount', 'rankableCount', 'unassessedCount', 'incompleteCount', 'pendingCount'];
function ModeRows({ data }) {
  return <div className="p7-section">
    {data.participationByMode && <Table caption="Participation by grading mode" rows={data.participationByMode} columns={[
      ['Mode', (row) => label(row.gradingMode)], ['Eligible', (row) => row.eligibleCount], ['Started', (row) => row.startedCount], ['Withdrawn', (row) => row.withdrawnCount], ['Participation', (row) => metric(row.participationRate, false, '%')],
    ]} />}
    {data.completionByMode && <Table caption="Completion by grading mode" rows={data.completionByMode} columns={[
      ['Mode', (row) => label(row.gradingMode)], ['Submitted', (row) => row.submittedCount], ['Expired', (row) => row.expiredCount], ['Cancelled', (row) => row.cancelledCount], ['Completion', (row) => metric(row.completionRate, false, '%')],
    ]} />}
    {data.scoreByMode?.map((row) => <ScoreMetrics key={row.gradingMode} row={row} />)}
  </div>;
}
function ScoreMetrics({ row }) {
  return <section className="p7-section"><h3>{label(row.gradingMode)} score evidence</h3>
    <p>Scoring version: {row.scoringVersion} · Mean score: {metric(row.meanPercentage, row.suppressed, '%')}</p>
    <Metrics data={row} fields={['rankableCount', 'unassessedCount', 'incompleteCount', 'pendingCount']} />
    <Table caption="Score distribution" rows={row.scoreBins ?? []} columns={[
      ['Percentage range', (bin) => `${bin.from}–${bin.to}%`], ['Count', (bin) => metric(bin.count, row.suppressed && bin.count == null)],
    ]} />
  </section>;
}
function TopicTable({ items, individual = false }) {
  return <Table caption="Topic performance" rows={items} columns={individual ? [
    ['Topic', (row) => label(row.topic)], ['Status', (row) => label(row.status)], ['Score', (row) => metric(row.score, false, '%')], ['Confidence', (row) => label(row.confidence)],
  ] : [
    ['Topic', (row) => label(row.topic)], ['Assessed', (row) => row.assessedCount], ['Unassessed', (row) => row.unassessedCount],
    ['Coverage', (row) => metric(row.assessmentCoverage, false, '%')], ['Weak share', (row) => metric(row.weakShare, row.suppressed, '%')],
    ['Pooled accuracy', (row) => metric(row.pooledPracticeAccuracy, row.suppressed, '%')],
    ['Evidence', (row) => row.suppressed ? 'Suppressed for privacy' : `${metric(row.eligibleSubmissions)} eligible submissions`],
    ['Requirements', (row) => row.evidenceRequirements ? `${row.evidenceRequirements.attemptedProblems} distinct problems, ${row.evidenceRequirements.eligibleSubmissions} eligible submissions` : 'Unavailable'],
  ]} />;
}
function DifficultyTable({ items, individual = false }) {
  return <Table caption="Difficulty performance" rows={items} columns={individual ? [
    ['Difficulty', (row) => label(row.difficulty)], ['Completion', (row) => metric(row.completionPercentage, false, '%')], ['Accuracy', (row) => metric(row.practiceAccuracy ?? row.accuracy, false, '%')],
  ] : [
    ['Difficulty', (row) => label(row.difficulty)], ['Completions', (row) => row.uniqueCompletions], ['Verified', (row) => row.verifiedCompletions],
    ['Assessed', (row) => row.assessedCount], ['Unassessed', (row) => row.unassessedCount],
    ['Mean coverage', (row) => metric(row.meanCoverage, row.suppressed, '%')], ['Pooled accuracy', (row) => metric(row.pooledAccuracy, row.suppressed, '%')],
  ]} />;
}
function AnalyticsContent({ tab, data }) {
  if (tab === 'overview') return <><Metrics data={data} fields={['approvedStudents', 'activeStudents', 'inactiveStudents', 'activeBatches', 'upcomingAssessments', 'conductedAssessments', 'cancelledAssessments', 'insufficientAssessmentEvidenceCount']} />
    <ModeRows data={data} /><ReadinessDistribution rows={data.readinessDistribution} /></>;
  if (tab === 'topics') return <TopicTable items={data.items} />;
  if (tab === 'difficulty') return <DifficultyTable items={data.items} />;
  if (tab === 'readiness') return <><Metrics data={data} fields={['assessedCount', 'unassessedCount']} /><ReadinessDistribution rows={data.distribution} />
    <Metrics data={data.confidenceCounts} fields={['low', 'moderate', 'high']} /></>;
  if (tab === 'assessments') return <><h2>Assessment totals</h2>{data.modeTotals.map((row) => <section key={row.gradingMode} className="p7-section">
    <Metrics data={row} fields={counts} /><p>{label(row.gradingMode)} · Participation {metric(row.participationRate, false, '%')} · Completion {metric(row.completionRate, false, '%')}</p><ScoreMetrics row={row} />
    </section>)}{data.items.map((row) => <details className="problem-panel p7-section" key={row.assessmentId}>
      <summary>{row.title} · {label(row.gradingMode)} · {row.cancelled ? 'Cancelled' : istDate(row.endAt)}</summary>
      <Metrics data={row} fields={['maximumScore', ...counts]} /><p>Participation {metric(row.participationRate, false, '%')} · Completion {metric(row.completionRate, false, '%')}</p><ScoreMetrics row={row} />
      <Table caption="Assessment topic points" rows={row.topicPerformance} columns={[
        ['Topic', (item) => label(item.topic)], ['Assessed', (item) => item.assessedCount],
        ['Earned', (item) => metric(item.earnedPoints, item.suppressed)], ['Possible', (item) => metric(item.assessablePoints, item.suppressed)],
        ['Percentage', (item) => metric(item.percentage, item.suppressed, '%')],
      ]} />
    </details>)}{!data.items.length && <p>No assessments in this date range.</p>}</>;
  if (tab === 'batches') return <><p className="p7-notice">{data.overlapNotice}</p>{data.items.map((row) => <details className="problem-panel p7-section" key={row.batchId}>
    <summary>{row.name}</summary><Metrics data={row} fields={['approvedStudents', 'activeStudents']} />
    <ReadinessDistribution rows={row.readinessDistribution} chart={false} /><Metrics data={row.assessedCounts} fields={['readiness', 'unassessed']} /><ModeRows data={row} />
    </details>)}{!data.items.length && <p>No matching batches.</p>}</>;
  return <><PageHeading title={data.displayName} description={data.batches.map((batch) => batch.name).join(', ') || 'Approved institutional student'} />
    <Metrics data={data.practice} fields={['completedProblems', 'verifiedSolved', 'outputBasedSolved']} />
    <DifficultyTable items={data.practice.difficulty} individual /><TopicTable items={data.practice.topics} individual />
    <h3>Practice readiness</h3><p>{metric(data.practice.readiness.displayScore)} · {label(data.practice.readiness.status)} · {label(data.practice.readiness.confidence)} confidence</p>
    <p>{data.practice.readiness.disclaimer}</p><h3>Recent practice activity</h3><Metrics data={data.practice.recentActivitySummary} fields={['eligibleSubmissions', 'successfulSubmissions', 'activeDays']} />
    <h3>Primary placement track</h3>{data.primaryTrack ? <p>{data.primaryTrack.title} · {data.primaryTrack.requiredCompleted}/{data.primaryTrack.requiredTotal} required problems · {metric(data.primaryTrack.progressPercentage, false, '%')}</p> : <p>No primary track.</p>}
    <h3>Institutional assessments by grading mode</h3>{data.institutionalAssessments.map((row) => <section key={row.gradingMode} className="p7-section">
      <h4>{label(row.gradingMode)}</h4><Metrics data={row} fields={counts.filter((key) => key in row)} />
      <Table caption="Recent assessment results" rows={row.latestResults} columns={[
        ['Assessment', (result) => result.title], ['Evidence', (result) => label(result.evidenceStatus)],
        ['Score', (result) => metric(result.totalScore)], ['Maximum', (result) => result.maximumScore], ['Rank', (result) => result.rank ?? 'Unranked'],
      ]} />
    </section>)}</>;
}

export function CoordinatorAnalytics({ institutionId, studentId }) {
  const base = scopePath('coordinator', institutionId);
  const [selected, setSelected] = useState('overview');
  const tab = studentId ? 'student' : selected;
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ batchId: studentId ? '' : params.get('batchId') ?? '', from: '', to: '', gradingMode: '' });
  const [page, setPage] = useState(1);
  const batches = usePhase7Resource(!studentId ? `${base}/batches?status=active&limit=25` : null);
  const dated = ['overview', 'assessments', 'batches', 'student'].includes(tab);
  const paged = ['assessments', 'batches'].includes(tab);
  const query = { ...(!['batches', 'student'].includes(tab) && { batchId: filters.batchId }),
    ...(dated && { from: istInstant(filters.from), to: istInstant(filters.to) }),
    ...(tab === 'assessments' && { gradingMode: filters.gradingMode }), ...(paged && { page, limit: 20 }) };
  const path = studentId ? `${base}/students/${studentId}/analytics` : tab === 'overview' ? `${base}/dashboard/overview` : `${base}/analytics/${tab}`;
  const resource = usePhase7Resource(withQuery(path, query));
  const change = (name) => (value) => { setFilters((old) => ({ ...old, [name]: value })); setPage(1); };
  return <section className="problem-panel p7-section">
    <PageHeading title={studentId ? 'Student analytics' : 'Institutional analytics'} description="Server-calculated evidence, separated by grading mode. Small cohort aggregates may be suppressed." />
    {!studentId && <nav className="p7-tabs" aria-label="Analytics views">{tabs.map((name) =>
      <button className="problem-button" key={name} aria-pressed={tab === name} onClick={() => { setSelected(name); setPage(1); }}>{label(name)}</button>)}</nav>}
    <div className="p7-grid">
      {!studentId && tab !== 'batches' && <SelectField name="Batch" value={filters.batchId} onChange={change('batchId')} empty="All institutional students" options={(batches.data?.items ?? []).map((row) => ({ value: row.id, label: row.name }))} />}
      {dated && <><Field name="From (IST)"><input type="datetime-local" value={filters.from} onChange={(event) => change('from')(event.target.value)} /></Field>
        <Field name="To (IST)"><input type="datetime-local" value={filters.to} onChange={(event) => change('to')(event.target.value)} /></Field></>}
      {tab === 'assessments' && <SelectField name="Grading mode" value={filters.gradingMode} onChange={change('gradingMode')} empty="All modes" options={modes} />}
    </div>
    <Phase6Error error={batches.error} localized retry={batches.retry} />
    <DataState resource={resource}>{(data) => <>
      <p>As of {istDate(data.asOf)} · Methodology {data.methodologyVersion} · Cohort {data.cohortCount}</p>
      <AnalyticsContent tab={tab} data={data} />
      <PaginationControls pagination={data.pagination} onPage={setPage} name="Analytics" />
    </>}</DataState>
  </section>;
}
