import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useProblemResource } from '../../hooks/useProblemRequest.js';
import { executionLabel, retryKey } from '../../services/judgeService.js';
import { phase6Actions, phase6Urls } from '../../services/phase6Service.js';
import { dateTime, label, problemPath } from '../../utils/phase6.js';
import { reviewBody, reviewOutcomes, submissionCandidate, successfulSubmission } from '../../utils/revisionReview.js';
import { usePhase6Mutation } from '../../hooks/usePhase6Mutation.js';
import { EmptyState, Modal, PaginationControls, Phase6Error, ResourceState } from './Phase6Ui.jsx';

export function OfficialSubmissionPicker({ resource, problemResource, schedule, selected, onSelect, onPage, disabled }) {
  if (!resource.data) return <ResourceState resource={resource} loading="Loading your submissions…" />;
  if (!problemResource.data) return <ResourceState resource={problemResource} loading="Checking the current problem revision…" />;
  const candidates = resource.data.items.filter((submission) => submissionCandidate(submission, schedule, problemResource.data.revision));
  return <div className="p6-section">
    <p className="p6-muted">Choose a completed official submission from this review cycle. CodeCampus will validate its eligibility when you submit the review.</p>
    {!candidates.length && <EmptyState>No eligible-looking submissions on this page. Complete an official submission in the workspace or choose a conceptual review.</EmptyState>}
    {candidates.length > 0 && <fieldset className="p6-radio"><legend>Official submission</legend>{candidates.map((submission) => <label key={submission.submissionId}>
      <input type="radio" name="revision-submission" value={submission.submissionId} checked={selected?.submissionId === submission.submissionId}
        disabled={disabled} onChange={() => onSelect(submission)} /> {executionLabel(submission.verdict)} · {dateTime(submission.completedAt, schedule.scheduleTimezone)}
    </label>)}</fieldset>}
    {selected && <p className="p6-muted">Selected: {executionLabel(selected.verdict)} · <Link to={`/submissions/${encodeURIComponent(selected.submissionId)}`} className="problem-link" target="_blank" rel="noreferrer">View submission</Link></p>}
    <PaginationControls name="Submission history" pagination={resource.data.pagination} onPage={onPage} />
  </div>;
}

export function ReviewForm({ schedule, reviewType, outcome, notes, submission, setReviewType, setOutcome, setNotes, picker, pending, error, onSubmit, reload }) {
  const failed = reviewType === 'official-practice' && submission && !successfulSubmission(submission);
  const valid = Boolean(reviewBody(schedule, { reviewType, outcome, notes, submission }));
  return <form className="p6-section" onSubmit={(event) => { event.preventDefault(); if (valid && !pending) onSubmit(); }}>
    <p className="p6-muted">{schedule.problem?.title} · Stage {schedule.stage} · Due {dateTime(schedule.nextReviewAt, schedule.scheduleTimezone)}</p>
    <fieldset disabled={pending} className="p6-radio"><legend>Review type</legend>
      <label><input type="radio" name="review-type" checked={reviewType === 'self-reported'} onChange={() => setReviewType('self-reported')} /> Conceptual (self-reported)</label>
      <label><input type="radio" name="review-type" checked={reviewType === 'official-practice'} onChange={() => setReviewType('official-practice')} /> Official practice</label>
    </fieldset>
    {reviewType === 'official-practice' ? picker : <p className="p6-muted">Record how well you recalled the solution during a conceptual review.</p>}
    <fieldset disabled={pending} className="p6-radio"><legend>How well did you recall the solution?</legend>
      {reviewOutcomes.map((rating) => <label key={rating}><input type="radio" name="review-outcome" checked={rating === outcome} disabled={Boolean(failed && rating !== 'again')}
        onChange={() => setOutcome(rating)} /> {label(rating)}</label>)}
    </fieldset>
    {failed && <p className="p6-muted">An unsuccessful official submission requires the Again outcome.</p>}
    <label className="problem-field">Notes (optional)<textarea maxLength={500} rows={3} value={notes} disabled={pending} onChange={(event) => setNotes(event.target.value)} /></label>
    <Phase6Error error={error} reload={reload} />
    <div className="p6-actions"><button type="submit" className="button-primary" disabled={!valid || pending}>{pending ? 'Recording review…' : 'Record review'}</button>
      {schedule.problem?.slug && <Link to={problemPath(schedule.problem.slug)} className="problem-link" target="_blank" rel="noreferrer">Open workspace</Link>}</div>
  </form>;
}

export function RevisionReviewDialog({ schedule, onClose, onSuccess, onReload, attemptRef }) {
  const [reviewType, setReviewType] = useState('self-reported');
  const [outcome, setOutcome] = useState('good');
  const [notes, setNotes] = useState('');
  const [page, setPage] = useState(1);
  const [submission, setSubmission] = useState(null);
  const mutation = usePhase6Mutation();
  const official = reviewType === 'official-practice';
  const submissions = useProblemResource(official ? phase6Urls.submissions(schedule.problemId, page) : null);
  const problem = useProblemResource(official && schedule.problem?.slug ? problemPath(schedule.problem.slug) : null);

  function select(value) {
    setSubmission(value);
    if (!successfulSubmission(value)) setOutcome('again');
    mutation.clearError();
  }
  function submit() {
    const body = reviewBody(schedule, { reviewType, outcome, notes, submission });
    if (!body) return;
    attemptRef.current = retryKey(attemptRef.current, schedule.id, body);
    const key = attemptRef.current.key;
    void mutation.submit((signal) => phase6Actions.review(schedule.id, body, key, signal), (data) => {
      attemptRef.current = null;
      onSuccess(data);
    });
  }
  return <Modal title="Record revision" onClose={onClose} busy={mutation.pending}>
    <ReviewForm schedule={schedule} reviewType={reviewType} outcome={outcome} notes={notes} submission={submission}
      setReviewType={(value) => { setReviewType(value); mutation.clearError(); }} setOutcome={setOutcome} setNotes={setNotes}
      picker={<OfficialSubmissionPicker resource={submissions} problemResource={problem} schedule={schedule} selected={submission}
        onSelect={select} onPage={setPage} disabled={mutation.pending} />} pending={mutation.pending} error={mutation.error} onSubmit={submit} reload={onReload} />
  </Modal>;
}
