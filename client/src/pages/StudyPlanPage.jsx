import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useProblemResource } from '../hooks/useProblemRequest.js';
import { useTodayPlan } from '../hooks/useTodayPlan.js';
import { usePhase6Mutation } from '../hooks/usePhase6Mutation.js';
import { useRetryDeadline } from '../hooks/useRetryDeadline.js';
import { phase6Actions, phase6Urls } from '../services/phase6Service.js';
import { dateTime, label, phase6Error } from '../utils/phase6.js';
import { EmptyState, PageHeading, PaginationControls, Phase6Error, ProblemReference, ProgressIndicator, ResourceState, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { PracticePreferences } from '../components/phase6/PracticePreferences.jsx';
import { TrackProgress } from '../components/phase6/TrackUi.jsx';

const refreshCap = 3;
const refreshCooldownMs = 60_000;
export function GoalCards({ goals }) {
  return <div className="p6-grid" aria-label="Daily goals">
    <article className="problem-panel p6-panel"><h3>Daily time budget</h3><strong className="p6-metric-number">{goals.targets.availableMinutes} min</strong><p className="p6-muted">{goals.localDate} · {goals.timezone}</p></article>
    <article className="problem-panel p6-panel"><h3>New practice</h3><ProgressIndicator name="New problems" value={goals.newProblemsPercentage} detail={`${goals.newProblemsCompleted} of ${goals.targets.newProblems} target completed`} /></article>
    <article className="problem-panel p6-panel"><h3>Revisions</h3><ProgressIndicator name="Revision goal" value={goals.revisionsPercentage} detail={`${goals.revisionsCompleted} of ${goals.targets.revisions} target completed`} />
      <p className="p6-muted">{goals.officialPracticeReviewed} official · {goals.selfReportedReviewed} self-reported</p></article>
    <article className="problem-panel p6-panel"><h3>Primary track activity</h3><strong className="p6-metric-number">{goals.trackProblemsCompleted}</strong><p className="p6-muted">New completions in the captured curriculum</p></article>
  </div>;
}

export function PlanTaskList({ items }) {
  if (!items.length) return <EmptyState>No tasks selected within your current targets and time budget.</EmptyState>;
  return <ul className="p6-list">{items.map((item) => <li className="problem-panel p6-row" key={item.problemId}>
    <div className="p6-section"><ProblemReference problem={item.problem} problemId={item.problemId} availability={item.status === 'unavailable' ? 'unavailable' : 'available'} topics />
      <p className="p6-muted">{label(item.activityType)} · {label(item.source)} · {item.estimatedMinutes} min estimated</p>
      {item.reasons?.length > 0 && <ul className="p6-inline-list p6-muted">{item.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>}
    </div><div className="p6-actions"><StatusBadge value={item.status} />
      {item.activityType === 'revision' && item.status === 'pending' && <Link className="problem-button" to="/student/revisions">Review</Link>}
      {item.source === 'primary-track' && <Link className="problem-link" to="/student/placement-tracks">Placement track</Link>}
    </div>
  </li>)}</ul>;
}
export function PlanSummary({ plan }) {
  return <div className="p6-section"><ProgressIndicator name="Plan progress" value={plan.progress.percentage} detail={`${plan.progress.completedCount} of ${plan.progress.plannedCount} tasks completed · ${plan.progress.estimatedMinutes} min estimated`} />
    <p className="p6-muted">Saved window: {dateTime(plan.windowStartAt, plan.timezone)} – {dateTime(plan.windowEndAt, plan.timezone)} · {plan.timezone}</p></div>;
}
export function RefreshAction({ plan, pending, disabled = false, error, onRefresh, reload }) {
  const retryAt = useMemo(() => error ? phase6Error(error).retryAt : null, [error]);
  const cooldownAt = new Date(Date.parse(plan.lastRefreshedAt ?? plan.generatedAt) + refreshCooldownMs).toISOString();
  const cooldown = useRetryDeadline(cooldownAt);
  const rateLimited = useRetryDeadline(retryAt);
  const open = useRetryDeadline(plan.windowEndAt);
  const capped = plan.refreshCount >= refreshCap;
  return <div className="p6-section"><div className="p6-actions"><button type="button" className="problem-button" disabled={disabled || pending || capped || cooldown || rateLimited || !open} onClick={() => onRefresh(plan.planVersion)}>{pending ? 'Refreshing plan…' : 'Refresh plan'}</button>
    <p className="p6-muted">{plan.refreshCount} of {refreshCap} refreshes used</p></div>
    {capped ? <p className="p6-muted">The daily refresh limit has been reached.</p> : cooldown && <p className="p6-muted">Refresh available {dateTime(cooldownAt, plan.timezone)}.</p>}
    {!open && <p className="p6-muted">This saved window has ended. Reload today's plan.</p>}
    <Phase6Error error={error} reload={reload} />
  </div>;
}
export function SuggestionCard({ suggestion, pending, disabled, onApply, onDismiss }) {
  return <section className="problem-panel p6-panel"><h2>Suggested preference adjustment</h2><p className="problem-copy">{suggestion.reason}</p>
    <ul className="p6-inline-list p6-muted">{Object.entries(suggestion.proposedChanges).map(([key, value]) => <li key={key}>{({ availableMinutes: 'Available minutes', newProblems: 'New problems', revisions: 'Revisions' })[key] ?? label(key)}: {String(value)}</li>)}</ul>
    <p className="p6-muted">Applies to your preferences. Issued plans keep their saved windows and targets until an explicit refresh.</p>
    <div className="p6-actions"><button type="button" className="button-primary" disabled={pending || disabled} onClick={onApply}>Apply suggestion</button>
      <button type="button" className="problem-button" disabled={pending} onClick={onDismiss}>Dismiss</button></div></section>;
}
export function PlanHistory({ items }) {
  if (!items.length) return <EmptyState>No study plan history yet.</EmptyState>;
  return <div className="p6-section">{items.map(({ plan, goals }) => <details className="problem-panel p6-panel" key={plan.id}>
    <summary className="p6-history-summary">{plan.localDate} · {plan.timezone} · {plan.progress.completedCount}/{plan.progress.plannedCount} tasks completed</summary>
    <div className="p6-section p6-divider"><PlanSummary plan={plan} /><GoalCards goals={goals} /><PlanTaskList items={plan.items} /></div>
  </details>)}</div>;
}

export function StudyPlanPage() {
  const today = useTodayPlan();
  const preferences = useProblemResource(phase6Urls.preferences);
  const todaySettled = Boolean(today.data || today.error);
  const goals = useProblemResource(todaySettled ? phase6Urls.goals : null);
  const [historyPage, setHistoryPage] = useState(1);
  const history = useProblemResource(todaySettled ? phase6Urls.history({ page: historyPage }) : null);
  const [dismissed, setDismissed] = useState('');
  const [notice, setNotice] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const prefMutation = usePhase6Mutation();
  const planMutation = usePhase6Mutation();
  const plan = today.data?.plan;
  const suggestion = today.data?.suggestion;
  const suggestionKey = suggestion ? JSON.stringify(suggestion) : '';
  function reloadToday() { today.retry(); goals.retry(); history.retry(); }
  function savePreferences(body, fromSuggestion = false) {
    void prefMutation.submit((signal) => phase6Actions.preferences(body, signal), () => {
      setNotice('Practice preferences saved.'); preferences.retry(); reloadToday();
      if (fromSuggestion) setDismissed(suggestionKey);
    });
  }
  return <div className="page-container problem-page phase6-page">
    <PageHeading title="Study planner" description="Your daily practice goals and prioritized tasks, using your actual practice and review history."><div className="p6-actions">
      <button type="button" className="problem-button" onClick={reloadToday}>Reload plan</button><button type="button" className="problem-button" aria-expanded={showSettings} aria-controls="practice-settings" onClick={() => setShowSettings(!showSettings)}>{showSettings ? 'Hide preferences' : 'Practice preferences'}</button>
    </div></PageHeading>
    {notice && <p className="auth-message" role="status">{notice}</p>}
    {today.data ? <><GoalCards goals={today.data.goals} />
      {goalSummary(goals)}
      {suggestion && dismissed !== suggestionKey && <SuggestionCard suggestion={suggestion} pending={prefMutation.pending} disabled={!preferences.data || planMutation.pending}
        onApply={() => savePreferences({ expectedVersion: preferences.data.version, ...suggestion.proposedChanges }, true)} onDismiss={() => setDismissed(suggestionKey)} />}
      {prefMutation.error && !showSettings && <Phase6Error error={prefMutation.error} reload={preferences.retry} />}
      {plan ? <section className="p6-section"><div className="p6-section-heading"><h2>Today's study plan</h2></div>
        <div className="problem-panel p6-panel"><PlanSummary plan={plan} /><RefreshAction plan={plan} pending={planMutation.pending} disabled={prefMutation.pending} error={planMutation.error} reload={reloadToday}
          onRefresh={(version) => void planMutation.submit((signal) => phase6Actions.refresh(version, signal), (data) => { today.accept(data); history.retry(); goals.retry(); setNotice('Plan refreshed.'); })} /></div>
        <PlanTaskList items={plan.items} />
      </section> : <EmptyState>No plan is available for this window. Reload to issue your daily plan.</EmptyState>}
    </> : <><ResourceState resource={today} loading="Loading or issuing today's study plan…" />{today.error && goals.data && <><GoalCards goals={goals.data.goals} />{goalSummary(goals)}</>}</>}
    <section id="practice-settings" hidden={!showSettings} className="problem-panel p6-panel"><h2>Practice preferences</h2>
      {showSettings && (preferences.data ? <PracticePreferences preferences={preferences.data} pending={prefMutation.pending || planMutation.pending} error={prefMutation.error} onSave={savePreferences} reload={preferences.retry} />
        : <ResourceState resource={preferences} loading="Loading practice preferences…" />)}
    </section>
    <section className="p6-section"><h2>Study plan history</h2>{history.data ? <><PlanHistory items={history.data.items} /><PaginationControls pagination={history.data.pagination} name="Plan history" onPage={setHistoryPage} /></>
      : <ResourceState resource={history} loading="Loading study plan history…" />}</section>
  </div>;
}

function goalSummary(resource) {
  if (!resource.data) return <ResourceState resource={resource} loading="Loading daily revision and track summaries…" />;
  return <section className="problem-panel p6-panel"><div className="p6-section-heading"><p>{resource.data.dueRevisionCount} available revisions due</p><Link className="problem-link" to="/student/revisions">Open revisions</Link></div>
    {resource.data.primaryTrackProgress && <TrackProgress name="Primary curriculum progress" progress={resource.data.primaryTrackProgress} />}
  </section>;
}
