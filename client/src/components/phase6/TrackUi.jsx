import { useState } from 'react';
import { ProblemBadge, TopicTags } from '../problems/ProblemUi.jsx';
import { difficulties, statuses } from '../../utils/problems.js';
import { categories, dateTime, label } from '../../utils/phase6.js';
import { EmptyState, ProblemReference, ProgressIndicator, StatusBadge } from './Phase6Ui.jsx';

export function TrackFilters({ initial = {}, administrator = false, onFilter }) {
  const [search, setSearch] = useState(initial.search ?? '');
  const [category, setCategory] = useState(initial.category ?? '');
  const [difficulty, setDifficulty] = useState(initial.difficulty ?? '');
  const [status, setStatus] = useState(initial.status ?? '');
  return <form className="problem-filters problem-panel" onSubmit={(event) => { event.preventDefault(); onFilter({ search: search.trim(), category, difficulty, ...(administrator && { status }) }); }}>
    <label className="problem-field problem-search">Search tracks<input type="search" maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    <label className="problem-field">Category<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></label>
    <label className="problem-field">Difficulty<select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}><option value="">All difficulties</option>{difficulties.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></label>
    {administrator && <label className="problem-field">Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></label>}
    <button className="problem-button" type="submit">Apply filters</button>
    <button className="problem-link" type="button" onClick={() => { setSearch(''); setCategory(''); setDifficulty(''); setStatus(''); onFilter({}); }}>Clear filters</button>
  </form>;
}

export function TrackMetadata({ track }) {
  return <><div className="problem-detail-meta"><ProblemBadge value={track.difficulty} /><StatusBadge value={track.category} />
    {track.companyLabel && <span className="problem-badge">{track.companyLabel}</span>}<span className="p6-muted">{track.estimatedDurationDays} days estimated</span>
  </div>{track.description && <p className="problem-copy">{track.description}</p>}
    {track.category === 'company-style' && <p className="p6-muted">{track.independentPracticeNotice ?? 'Independent CodeCampus practice resource. No company affiliation or endorsement is implied.'}</p>}</>;
}
export function TrackCard({ track, onOpen }) {
  return <article className="problem-panel p6-panel"><h3>{track.title}</h3><TrackMetadata track={track} />
    <p className="p6-muted">{track.moduleCount} modules · {track.requiredProblemCount} required · {track.optionalProblemCount} optional</p>
    {track.reasons?.length > 0 && <ul className="p6-inline-list p6-muted">{track.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>}
    <button type="button" className="problem-button" onClick={() => onOpen(track)} aria-label={`View ${track.title}`}>View track</button>
  </article>;
}
export function TrackCards({ items, onOpen, empty = 'No published placement tracks match these filters.' }) {
  return items.length ? <div className="p6-grid">{items.map((track) => <TrackCard key={track.id} track={track} onOpen={onOpen} />)}</div> : <EmptyState>{empty}</EmptyState>;
}
export function TrackProgress({ progress, name = 'Required progress' }) {
  return <div className="p6-section"><ProgressIndicator name={name} value={progress.requiredPercentage}
    detail={`${progress.requiredCompleted} of ${progress.requiredTotal} required problems completed`} />
    <p className="p6-muted">Optional problems: {progress.optionalCompleted} of {progress.optionalTotal} completed</p></div>;
}
export function Curriculum({ track, progress }) {
  return <div className="p6-section">
    <TrackMetadata track={track} />
    <section className="p6-section"><h3>Objectives</h3>{track.objectives.length ? <ul className="p6-inline-list problem-copy">{track.objectives.map((objective, index) => <li key={index}>{objective}</li>)}</ul> : <p className="p6-muted">No objectives added.</p>}</section>
    <section className="p6-section"><h3>Prerequisites</h3>{track.prerequisites.length ? <TopicTags topics={track.prerequisites} catalog={[]} /> : <p className="p6-muted">No prerequisites listed.</p>}</section>
    <section className="p6-section"><h3>Curriculum</h3>{!track.modules.length && <EmptyState>No modules added yet.</EmptyState>}
      {track.modules.map((module, index) => <article className="problem-panel p6-panel" key={index}>
        <h3>{index + 1}. {module.title}</h3>{module.description && <p className="problem-copy">{module.description}</p>}
        {progress?.modules?.[index] && <TrackProgress progress={progress.modules[index]} name={`Module ${index + 1} required progress`} />}
        {!module.problems.length ? <p className="p6-muted">No problems in this module.</p> : <ol className="p6-list">{module.problems.map((entry) => <li key={entry.problemId} className="p6-row p6-divider">
          <ProblemReference problem={entry.problem ?? (entry.title ? entry : null)} problemId={entry.problemId} availability={entry.availability} topics />
          <StatusBadge value={entry.required ? 'required' : 'optional'} />
        </li>)}</ol>}
      </article>)}
    </section>
  </div>;
}
export function EnrollmentCard({ enrollment, onOpen }) {
  return <article className="problem-panel p6-panel">
    <div className="p6-section-heading"><h3>{enrollment.curriculum.title}</h3><div className="p6-actions"><StatusBadge value={enrollment.status} />{enrollment.isPrimary && <span className="problem-badge p6-status--active">Primary track</span>}</div></div>
    <TrackProgress progress={enrollment.progress} />
    <p className="p6-muted">Enrolled curriculum version {enrollment.enrolledTrackVersion} · Target {enrollment.targetCompletionDate ?? 'Not set'}</p>
    {enrollment.curriculum.category === 'company-style' && <p className="p6-muted">{enrollment.curriculum.independentPracticeNotice}</p>}
    {enrollment.progress.completedAt && <p className="p6-muted">Requirements completed {dateTime(enrollment.progress.completedAt)}</p>}
    <button type="button" className="problem-button" onClick={() => onOpen(enrollment)} aria-label={`Manage ${enrollment.curriculum.title}`}>View progress and manage</button>
  </article>;
}
