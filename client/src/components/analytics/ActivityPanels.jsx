import { lazy, Suspense, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChartNoAxesCombined, ChartPie, History } from 'lucide-react';
import { VerdictBadge } from '../judge/ExecutionResult.jsx';
import { gradingMethodLabel, submissionUrl } from '../../services/judgeService.js';
import { calendarLabel, percent, summarizeTrend, verdictLabel } from '../../utils/analytics.js';
import { ProblemBadge } from '../problems/ProblemUi.jsx';

function ChartFallback() {
  return <p className="analytics-chart-empty" role="status">Chart unavailable. The data summary is still available.</p>;
}

const TrendChart = lazy(() => import('./AnalyticsCharts.jsx').then(({ TrendChart }) => ({ default: TrendChart }))
  .catch(() => ({ default: ChartFallback })));
const VerdictChart = lazy(() => import('./AnalyticsCharts.jsx').then(({ VerdictChart }) => ({ default: VerdictChart }))
  .catch(() => ({ default: ChartFallback })));
const verdictColors = {
  accepted: '#75b3a3', accepted_output_based: '#a5dda9', wrong_answer: '#dd8077',
  wrong_answer_output_based: '#eea39a', compilation_error: '#e6c582', inferred_compilation_error: '#cf9d67',
  runtime_error: '#c1a5de', inferred_runtime_error: '#d4afc0', time_limit_exceeded: '#92aee0',
  memory_limit_exceeded: '#adb7d6', output_limit_exceeded: '#bcad9a',
};

export function PerformanceTrends({ days }) {
  const [period, setPeriod] = useState(30);
  const [mode, setMode] = useState('submissions');
  const rangeLabel = useId();
  const visible = days.slice(-period);
  const totals = summarizeTrend(visible);
  const showChart = mode === 'cumulative' ? visible.some(({ cumulativeCompletions }) => cumulativeCompletions > 0) : totals.attempts > 0;
  return <section className="analytics-panel" aria-labelledby="trends-title">
    <div className="analytics-section-header">
      <div><h2 id="trends-title"><ChartNoAxesCombined aria-hidden="true" size={19} /> Performance trends</h2>
        <p id={rangeLabel}>Daily results over the last {period} days</p></div>
      <div className="analytics-periods" role="group" aria-label="Performance period">
        {[7, 30, 90].map((days) => <button key={days} type="button" aria-pressed={period === days} aria-label={`Last ${days} days`}
          onClick={() => setPeriod(days)}>{days}d</button>)}
      </div>
    </div>
    <div className="analytics-trend-summary">
      <p>{totals.attempts} eligible · {totals.successes} successful · {totals.completions} first completions</p>
      <label className="analytics-select"><span className="sr-only">Trend metric</span>
        <select value={mode} onChange={(event) => setMode(event.target.value)}>
          <option value="submissions">Submissions</option>
          <option value="accuracy">Practice accuracy</option>
          <option value="cumulative">Total completed</option>
        </select>
      </label>
    </div>
    {showChart ? <Suspense fallback={<p className="analytics-chart-empty" role="status">Loading chart…</p>}>
      <TrendChart data={visible} mode={mode} />
    </Suspense> : <p className="analytics-chart-empty">No {mode === 'cumulative' ? 'completed problems' : 'eligible submissions'} in this period.</p>}
    {showChart && <details className="analytics-trend-data"><summary>View daily data</summary>
      <div className="analytics-trend-table"><table aria-describedby={rangeLabel}>
        <thead><tr><th scope="col">Date</th><th scope="col">Attempts</th><th scope="col">Successful</th><th scope="col">Unsuccessful</th>
          <th scope="col">First completions</th><th scope="col">Total completed</th><th scope="col">Accuracy</th></tr></thead>
        <tbody>{visible.map((day) => <tr key={day.date}><th scope="row">{calendarLabel(day.date)}</th>
          <td>{day.attempts}</td><td>{day.successes}</td><td>{day.unsuccessful}</td><td>{day.firstTimeCompletions}</td>
          <td>{day.cumulativeCompletions}</td><td>{percent(day.accuracy)}</td></tr>)}</tbody>
      </table></div>
    </details>}
  </section>;
}

export function VerdictDistribution({ verdicts }) {
  const distribution = verdicts.distribution.map((row) => ({
    ...row, label: verdictLabel(row.verdict), color: verdictColors[row.verdict] ?? '#b5bdb6',
  }));
  return <section className="analytics-panel" aria-labelledby="verdicts-title">
    <div className="analytics-section-header"><div><h2 id="verdicts-title"><ChartPie aria-hidden="true" size={19} /> Submission verdicts</h2>
      <p>{verdicts.total} lifetime eligible submissions</p></div></div>
    {distribution.length ? <div className="analytics-verdict-layout">
      <Suspense fallback={<p className="analytics-chart-empty" role="status">Loading chart…</p>}>
        <VerdictChart distribution={distribution} />
      </Suspense>
      <ul className="analytics-verdict-legend">
        {distribution.map(({ verdict, label, count, percentage, color }) => <li key={verdict}>
          <i aria-hidden="true" style={{ backgroundColor: color }} /><span>{label}</span><strong>{count} · {percent(percentage)}</strong>
        </li>)}
      </ul>
    </div> : <p className="analytics-chart-empty">Submit a solution to see your verdict distribution.</p>}
    <dl className="analytics-exclusions">
      {Object.entries(verdicts.excluded).map(([key, count]) => <div key={key}>
        <dt>{key === 'other' ? 'Other excluded' : key}</dt><dd>{count}</dd>
      </div>)}
    </dl>
  </section>;
}

export function RecentActivity({ items, timezone }) {
  const dateFormat = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: timezone,
  });
  return <section className="analytics-panel" aria-labelledby="recent-title">
    <div className="analytics-section-header"><div><h2 id="recent-title"><History aria-hidden="true" size={19} /> Recent submissions</h2>
      <p>Official submissions · {timezone}</p></div>
      <Link className="problem-link" to="/submissions">View history <ArrowRight aria-hidden="true" size={15} /></Link></div>
    {items.length ? <ol className="analytics-recent">
      {items.map((job) => <li key={job.submissionId}>
        <div><Link className="analytics-recent-title" to={submissionUrl(job.submissionId)}>{job.problemTitle}</Link>
          <time dateTime={job.createdAt}>{dateFormat.format(new Date(job.createdAt))}</time></div>
        <div><VerdictBadge value={job.verdict ?? job.status} /><ProblemBadge value={job.difficulty} /></div>
        <small>{[
          gradingMethodLabel(job.gradingMethod), job.practiceCompleted && 'Practice completion',
          job.reportedMetrics.cpuTime != null && `Reported CPU ${job.reportedMetrics.cpuTime}`,
          job.reportedMetrics.memory != null && `Reported memory ${job.reportedMetrics.memory}`,
        ].filter(Boolean).join(' · ')}</small>
      </li>)}
    </ol> : <p className="analytics-callout">No official submissions yet. Open a problem and submit your first solution.</p>}
  </section>;
}
