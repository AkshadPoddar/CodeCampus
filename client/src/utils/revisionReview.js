export const revisionCategories = ['overdue', 'today', 'upcoming', 'unavailable'];
export const reviewOutcomes = ['again', 'hard', 'good', 'easy'];
const unsuccessful = ['wrong_answer', 'wrong_answer_output_based', 'compilation_error', 'runtime_error', 'time_limit_exceeded',
  'memory_limit_exceeded', 'output_limit_exceeded', 'inferred_compilation_error', 'inferred_runtime_error'];
export const successfulSubmission = (submission) => ['accepted', 'accepted_output_based'].includes(submission?.verdict);

// Filter visible candidates by the public history fields. The review API performs the final ownership,
// eligibility, current-cycle, and previously-used-evidence checks.
export function submissionCandidate(submission, schedule, currentRevision) {
  return submission.type === 'submission' && submission.status === 'completed' && submission.executionMode === 'live'
    && !submission.simulated && submission.problemId === schedule.problemId && submission.revision === currentRevision
    && Date.parse(submission.createdAt) >= Date.parse(schedule.nextReviewAt)
    && Date.parse(submission.completedAt) > Date.parse(schedule.firstCompletedAt)
    && (successfulSubmission(submission) || unsuccessful.includes(submission.verdict));
}
export function reviewBody(schedule, { reviewType, outcome, notes, submission }) {
  if (!reviewOutcomes.includes(outcome) || !['self-reported', 'official-practice'].includes(reviewType) || notes.trim().length > 500) return null;
  if (reviewType === 'official-practice' && (!submission?.submissionId || (!successfulSubmission(submission) && outcome !== 'again'))) return null;
  return { expectedVersion: schedule.version, reviewType, outcome, notes: notes.trim(),
    ...(reviewType === 'official-practice' && { submissionId: submission.submissionId }) };
}
