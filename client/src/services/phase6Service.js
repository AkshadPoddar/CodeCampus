import { protectedApi } from './api.js';
import { readProblemData } from './problemService.js';

// Phase 6 lists use the API's bounded page/limit values and its existing response envelope.
export function phase6ListUrl(path, { page = 1, limit = 20, ...filters } = {}) {
  const params = new URLSearchParams({ page: String(Math.max(1, Math.min(1000, Math.trunc(Number(page) || 1)))),
    limit: String(Math.max(1, Math.min(25, Math.trunc(Number(limit) || 20)))) });
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return `${path}?${params}`;
}

const id = (value) => encodeURIComponent(value);
const revisions = '/student/revisions';
const catalog = '/placement-tracks';
const enrollments = '/student/placement-tracks';
const plans = '/student/study-plan';
const tracks = '/admin/placement-tracks';

export const phase6Urls = {
  revisionOverview: `${revisions}/overview`,
  revisions: (query) => phase6ListUrl(revisions, query),
  revisionHistory: (query) => phase6ListUrl(`${revisions}/history`, query),
  submissions: (problemId, page) => phase6ListUrl('/submissions', { problemId, page }),
  catalog: (query) => phase6ListUrl(catalog, query),
  track: (slug) => `${catalog}/${id(slug)}`,
  enrollments: (query) => phase6ListUrl(enrollments, query),
  enrollmentProgress: (trackId) => `${enrollments}/${id(trackId)}/progress`,
  preferences: '/student/practice-preferences',
  today: `${plans}/today`,
  history: (query) => phase6ListUrl(`${plans}/history`, query),
  goals: '/student/daily-goals',
  adminTracks: (query) => phase6ListUrl(tracks, query),
  adminTrack: (trackId) => `${tracks}/${id(trackId)}`,
};

export const readPhase6 = readProblemData;

async function write(method, url, body, signal, headers) {
  const { data } = await protectedApi.request({ method, url, data: body, signal, headers, timeout: 15000 });
  return data.data;
}

export const phase6Actions = {
  reconcile: (signal) => write('post', `${revisions}/reconcile`, {}, signal),
  review: (revisionId, body, key, signal) => write('post', `${revisions}/${id(revisionId)}/review`, body, signal, { 'Idempotency-Key': key }),
  enroll: (trackId, body, signal) => write('post', `${enrollments}/${id(trackId)}/enroll`, body, signal),
  updateEnrollment: (trackId, body, signal) => write('patch', `${enrollments}/${id(trackId)}`, body, signal),
  preferences: (body, signal) => write('patch', phase6Urls.preferences, body, signal),
  generate: (signal) => write('post', `${plans}/today/generate`, {}, signal),
  refresh: (expectedVersion, signal) => write('post', `${plans}/today/refresh`, { expectedVersion }, signal),
  createTrack: (body, signal) => write('post', tracks, body, signal),
  updateTrack: (trackId, body, signal) => write('patch', phase6Urls.adminTrack(trackId), body, signal),
  transitionTrack: (trackId, action, expectedVersion, signal) => write('post', `${phase6Urls.adminTrack(trackId)}/${id(action)}`, { expectedVersion }, signal),
};
