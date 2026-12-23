import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Layers, RotateCcw } from 'lucide-react';
import { LoadingState, Phase6Error, ProgressIndicator } from './Phase6Ui.jsx';
import { TrackProgress } from './TrackUi.jsx';

function SummaryState({ resource, label }) {
  return resource.error ? <Phase6Error error={resource.error} retry={resource.retry} localized /> : <LoadingState>Loading {label}…</LoadingState>;
}

export function DashboardPhase6({ revisions, goals, enrollments }) {
  const primary = enrollments.data?.items.find(({ isPrimary }) => isPrimary);
  return <section className="p6-section" aria-labelledby="dashboard-study-heading"><h2 id="dashboard-study-heading" className="p6-dashboard-title">Your study plan</h2>
    <div className="p6-grid">
      <article className="problem-panel p6-panel p6-dashboard-card"><h3><RotateCcw size={17} aria-hidden="true" /> Revisions</h3>
        {revisions.data ? <><strong className="p6-metric-number">{revisions.data.dueTodayCount} due today</strong><p className="p6-muted">{revisions.data.overdueCount} overdue · {revisions.data.reviewedToday.total} reviewed today</p></>
          : <SummaryState resource={revisions} label="revision summary" />}
        <Link to="/student/revisions" className="problem-link">Open revisions <ArrowRight size={14} aria-hidden="true" /></Link>
      </article>
      <article className="problem-panel p6-panel p6-dashboard-card"><h3><CalendarDays size={17} aria-hidden="true" /> Daily goals</h3>
        {goals.data ? <><ProgressIndicator name="New problems" value={goals.data.goals.newProblemsPercentage} detail={`${goals.data.goals.newProblemsCompleted} / ${goals.data.goals.targets.newProblems} completed`} />
          <ProgressIndicator name="Revisions" value={goals.data.goals.revisionsPercentage} detail={`${goals.data.goals.revisionsCompleted} / ${goals.data.goals.targets.revisions} reviewed`} /></>
          : <SummaryState resource={goals} label="daily goals" />}
        <Link to="/student/study-plan" className="problem-link">Open study planner <ArrowRight size={14} aria-hidden="true" /></Link>
      </article>
      <article className="problem-panel p6-panel p6-dashboard-card"><h3><Layers size={17} aria-hidden="true" /> Primary placement track</h3>
        {enrollments.data ? primary ? <><strong>{primary.curriculum.title}</strong><TrackProgress progress={primary.progress} /></>
          : <p className="p6-muted">{enrollments.data.pagination.hasNextPage ? 'Open your enrolled tracks to see or select your primary track.' : 'Select an active enrollment as your primary track.'}</p>
          : <SummaryState resource={enrollments} label="placement tracks" />}
        <Link to="/student/placement-tracks" className="problem-link">Open placement tracks <ArrowRight size={14} aria-hidden="true" /></Link>
      </article>
    </div>
  </section>;
}
