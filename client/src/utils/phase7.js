import { dateTime } from './phase6.js';

export function withQuery(path, filters = {}) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value !== '' && value != null) query.set(name, String(value));
  }
  return query.size ? `${path}?${query}` : path;
}

export const scopePath = (role, institutionId) => `/${role}/institutions/${encodeURIComponent(institutionId)}`;
export const assessmentPath = (id) => `/student/assessments/${encodeURIComponent(id)}`;
export const attemptPath = (id) => `/student/assessment-attempts/${encodeURIComponent(id)}`;

export function clockAnchor(deadlineAt, serverTime, started, received) {
  const duration = Date.parse(deadlineAt) - Date.parse(serverTime);
  return { remaining: Number.isFinite(duration) ? Math.max(0, duration - Math.max(0, received - started)) : 0, received };
}

export const remainingAt = (anchor, now) => anchor ? Math.max(0, anchor.remaining - Math.max(0, now - anchor.received)) : 0;
export function countdown(ms) {
  const seconds = Math.ceil(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

export function istInput(value) {
  if (!value) return '';
  return new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16);
}
export const istInstant = (value) => value ? new Date(`${value}:00+05:30`).toISOString() : null;
export const istDate = (value) => value ? dateTime(value, 'Asia/Kolkata') : 'Not scheduled';

const draftPrefix = 'codecampus:assessment-draft:';
export const attemptDraftPrefix = (userId, assessmentId, attemptId) => `${draftPrefix}${userId}:${assessmentId}:${attemptId}:`;
export const draftKey = (userId, attempt, problem) => `${attemptDraftPrefix(userId, attempt.assessmentId, attempt.id)}${problem.snapshotId}:${problem.revision}:java`;

export function clearAssessmentDrafts({ userId, preserveUserId, attemptId, prefix = draftPrefix } = {}) {
  try {
    const storage = globalThis.localStorage;
    for (let index = storage.length - 1; index >= 0; index -= 1) {
      const key = storage.key(index);
      if (key?.startsWith(prefix) && (!userId || key.startsWith(draftPrefix + userId + ':'))
        && (!preserveUserId || !key.startsWith(draftPrefix + preserveUserId + ':'))
        && (!attemptId || (userId && key.slice(draftPrefix.length).split(':')[2] === attemptId))) storage.removeItem(key);
    }
  } catch { /* Storage may be unavailable in private browsing. */ }
}

export function clearTerminalAttemptDraft(userId, attempt) {
  if (userId && attempt?.id && ['submitted', 'expired', 'cancelled'].includes(attempt.status)) {
    clearAssessmentDrafts({ userId, attemptId: attempt.id });
  }
}

export function membershipActions(status, coordinator = false) {
  if (status === 'approved') return ['revoked'];
  if (!coordinator && status === 'pending') return ['approved', 'rejected'];
  return ['rejected', 'revoked'].includes(status) && (!coordinator || status === 'revoked') ? ['approved'] : [];
}

export function readDraft(key, starter) {
  try { return globalThis.localStorage.getItem(key) ?? starter; } catch { return starter; }
}
export function saveDraft(key, code) {
  try { globalThis.localStorage.setItem(key, code); return true; } catch { return false; }
}

export const metric = (value, suppressed = false, suffix = '') => suppressed ? 'Suppressed for privacy'
  : value == null ? 'Insufficient evidence' : `${value}${suffix}`;

export function assessmentJobDisplay(job, active) {
  const { id, type, status, verdict, publicMessage, simulated } = job;
  return { id, type, status, verdict, publicMessage, simulated,
    ...(active && type === 'sample-run' && { cases: job.cases?.map(({ caseId, order, output, verdict: caseVerdict }) =>
      ({ caseId, order, output, verdict: caseVerdict })) }),
  };
}
