export function attemptDeadline(assessment, startedAt) {
  return new Date(Math.min(+assessment.endAt, +startedAt + assessment.durationMinutes * 60000));
}

export function effectiveAttempt(attempt, event, now, reason = null, reasonAt = now) {
  if (!attempt || attempt.status !== 'in-progress') return attempt;
  const cancellationReason = event.status === 'cancelled' ? 'event-cancelled'
    : reason === 'institution-suspended' ? 'event-cancelled' : reason;
  const cancelledAt = event.status === 'cancelled' ? event.cancelledAt ?? now : reasonAt;
  if (attempt.deadlineAt <= now && (!cancellationReason || attempt.deadlineAt <= cancelledAt)) {
    return { ...attempt, status: 'expired', finishedAt: attempt.deadlineAt, closureReason: 'deadline' };
  }
  if (['event-cancelled', 'membership-revoked', 'inactive-account'].includes(cancellationReason)) {
    return { ...attempt, status: 'cancelled', finishedAt: cancelledAt, closureReason: cancellationReason };
  }
  return attempt;
}
