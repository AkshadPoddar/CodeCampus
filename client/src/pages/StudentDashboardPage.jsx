import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CircleCheck, Flame, Gauge, RefreshCw, Target } from 'lucide-react';
import { ActivityHeatmap } from '../components/analytics/ActivityHeatmap.jsx';
import { DashboardProfile } from '../components/DashboardProfile.jsx';
import { PerformanceTrends, RecentActivity, VerdictDistribution } from '../components/analytics/ActivityPanels.jsx';
import { DifficultyProgress, ReadinessIndicator, Recommendations, TopicAnalysis } from '../components/analytics/PracticeSummary.jsx';
import { ProblemError } from '../components/problems/ProblemUi.jsx';
import { DashboardPhase6 } from '../components/phase6/DashboardPhase6.jsx';
import { phase6Urls } from '../services/phase6Service.js';
import { useProblemResource } from '../hooks/useProblemRequest.js';
import { percent, scoreLabel, titleCase } from '../utils/analytics.js';
import './studentDashboard.css';

export const analyticsOverviewUrl = '/student/analytics/overview';
export const analyticsActivityUrl = '/student/analytics/activity?period=90';

function Metric({ icon: Icon, label, value, detail }) {
  return <div className="analytics-metric">
    <dt><span className="analytics-metric-icon"><Icon aria-hidden="true" size={17} /></span>{label}</dt>
    <dd><strong>{value ?? '—'}</strong><small>{detail}</small></dd>
  </div>;
}

function LoadingMetric({ label }) {
  return <div className="analytics-metric" aria-busy="true"><dt>{label}</dt><dd><span className="analytics-skeleton" /></dd></div>;
}

function AnalyticsPlaceholder({ resource, label }) {
  if (resource.error) return <ProblemError error={resource.error} retry={resource.retry} fallback={`Could not load ${label}. Try again in a moment.`} />;
  return <div className="analytics-panel analytics-placeholder" role="status" aria-busy="true">
    <p>Loading {label}…</p><span className="analytics-skeleton" /><span className="analytics-skeleton" />
  </div>;
}

export function StudentDashboardContent({ user, overview, activity, refresh, study }) {
  const summary = overview.data;
  const history = activity.data;
  const stats = summary?.overview;
  const streaks = history?.streaks;
  return <div className="page-container analytics-page">
    <header className="analytics-welcome">
      <div><p className="analytics-eyebrow">Student dashboard</p>
        <h1>Welcome, {user.fullName}</h1>
        <p>{stats?.attemptedProblems === 0 ? 'Start with an Easy problem and build your practice history.'
          : 'Review your coding practice and decide what to work on next.'}</p></div>
      <div className="analytics-welcome-actions">
        <button type="button" className="problem-button" onClick={refresh} aria-label="Refresh analytics"><RefreshCw size={16} aria-hidden="true" /> Refresh</button>
        <Link className="button-primary" to="/problems">Continue practice <ArrowRight size={17} aria-hidden="true" /></Link>
      </div>
    </header>
    <nav className="analytics-nav" aria-label="Dashboard sections">
      {history && <a href="#activity">Activity</a>}{summary && <>
        <a href="#topics">Topic analysis</a><a href="#recommendations">Recommendations</a><a href="#readiness">Readiness</a>
      </>}
      <Link to="/submissions">Submission history</Link>
    </nav>
    <dl className="analytics-metrics" aria-label="Practice overview">
      {!summary && !overview.error ? <LoadingMetric label="Problems completed" /> : <Metric icon={CircleCheck} label="Problems completed"
        value={stats?.completedProblems} detail={stats ? `${stats.attemptedProblems} unique problems attempted` : 'Unavailable'} />}
      {!summary && !overview.error ? <LoadingMetric label="Practice accuracy" /> : <Metric icon={Target} label="Practice accuracy" value={percent(stats?.practiceAccuracy)}
        detail={stats ? stats.eligibleSubmissions ? `${stats.successfulSubmissions} successful · ${stats.unsuccessfulSubmissions} unsuccessful` : 'No eligible submissions yet' : 'Unavailable'} />}
      {!history && !activity.error ? <LoadingMetric label="Current streak" /> : <Metric icon={Flame} label="Current streak"
        value={streaks ? `${streaks.currentStreak} ${streaks.currentStreak === 1 ? 'day' : 'days'}` : null}
        detail={streaks ? `${streaks.longestStreak} days longest` : 'Unavailable'} />}
      {!summary && !overview.error ? <LoadingMetric label="Practice readiness" /> : <Metric icon={Gauge} label="Practice readiness"
        value={scoreLabel(summary?.readiness.displayScore ?? summary?.readiness.score)}
        detail={summary ? titleCase(summary.readiness.status) : 'Unavailable'} />}
    </dl>
    {stats && <p className="analytics-grading">{stats.eligibleSubmissions} eligible submissions · {stats.outputBasedCompletedProblems} output-based completions · {stats.verifiedCompletedProblems} verified completions</p>}
    {study && <DashboardPhase6 {...study} />}
    {history ? <ActivityHeatmap days={history.heatmap} streaks={streaks} thresholds={history.heatmapThresholds} timezone={history.timezone} />
      : <AnalyticsPlaceholder resource={activity} label="coding activity and trends" />}
    {!summary && <AnalyticsPlaceholder resource={overview} label="practice analytics and recommendations" />}
    {(summary || history) && <div className="analytics-row">
      {history && <PerformanceTrends days={history.trends} />}
      {summary && <DifficultyProgress rows={summary.difficulty} lifetime={stats.lifetimeCompletedByDifficulty} />}
    </div>}
    {summary && <>
      <div className="analytics-row">
        <TopicAnalysis topics={summary.topics} assessment={summary.topicAssessment} />
        <Recommendations items={summary.recommendations} topics={summary.topics} />
      </div>
      <ReadinessIndicator readiness={summary.readiness} />
    </>}
    {history && <div className="analytics-row">
      <RecentActivity items={history.recentActivity} timezone={history.timezone} />
      <VerdictDistribution verdicts={history.verdicts} />
    </div>}
    <details className="analytics-panel analytics-profile">
      <summary>Student profile</summary>
      <DashboardProfile user={user} />
    </details>
  </div>;
}

export function StudentDashboardPage({ user }) {
  const overview = useProblemResource(analyticsOverviewUrl);
  const activity = useProblemResource(analyticsActivityUrl);
  const revisions = useProblemResource(phase6Urls.revisionOverview);
  const goals = useProblemResource(phase6Urls.goals);
  const enrollments = useProblemResource(phase6Urls.enrollments({ status: 'active', limit: 25 }));
  const { retry: retryOverview } = overview;
  const { retry: retryActivity } = activity;
  const { retry: retryRevisions } = revisions;
  const { retry: retryGoals } = goals;
  const { retry: retryEnrollments } = enrollments;

  useEffect(() => {
    // Returning from the workspace remounts the route. Returning to an already-open tab also refreshes it.
    function refreshVisibleDashboard() {
      if (document.visibilityState === 'visible') {
        retryOverview();
        retryActivity();
        retryRevisions(); retryGoals(); retryEnrollments();
      }
    }
    document.addEventListener('visibilitychange', refreshVisibleDashboard);
    return () => document.removeEventListener('visibilitychange', refreshVisibleDashboard);
  }, [retryOverview, retryActivity, retryRevisions, retryGoals, retryEnrollments]);

  return <StudentDashboardContent user={user} overview={overview} activity={activity} study={{ revisions, goals, enrollments }}
    refresh={() => { retryOverview(); retryActivity(); retryRevisions(); retryGoals(); retryEnrollments(); }} />;
}
