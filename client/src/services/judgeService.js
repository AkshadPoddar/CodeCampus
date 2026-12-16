import { protectedApi } from './api.js';

export const submissionsUrl = '/submissions';
export const submissionUrl = (id) => `${submissionsUrl}/${id}`;
export const runUrl = (id) => `/runs/${id}`;
export const problemHistoryUrl = (slug) => `/problems/${slug}/submissions`;

export async function requestExecution(slug, action, body, key, signal) {
  const { data } = await protectedApi.post(`/problems/${encodeURIComponent(slug)}/${action}`, body, {
    headers: { 'Idempotency-Key': key }, signal, timeout: 15000,
  });
  return data.data;
}

export function retryKey(previous, action, body, generate = () => crypto.randomUUID()) {
  const fingerprint = JSON.stringify([action, body]);
  return previous?.fingerprint === fingerprint ? previous : { fingerprint, key: generate() };
}

export const executionPending = (job) => ['queued', 'running'].includes(job?.status);

const labels = {
  accepted: 'Accepted', wrong_answer: 'Wrong Answer', compilation_error: 'Compilation Error',
  runtime_error: 'Runtime Error', time_limit_exceeded: 'Time Limit Exceeded',
  inferred_compilation_error: 'Compilation Error (Inferred)', inferred_runtime_error: 'Runtime Error (Inferred)',
  memory_limit_exceeded: 'Memory Limit Exceeded', output_limit_exceeded: 'Output Limit Exceeded',
  execution_error: 'Execution Error', judge_error: 'Infrastructure Error', quota_exceeded: 'Quota Exceeded',
  output_matched: 'Output Matched', output_differs: 'Output Differs',
  output_received_unverified: 'Output Received — Execution Unverified',
  all_outputs_matched_unverified: 'All Outputs Matched — Unverified',
  accepted_output_based: 'Accepted (Output-based)', wrong_answer_output_based: 'Wrong Answer (Output-based)',
  execution_completed: 'Execution Completed', queued: 'Queued', running: 'Running', cancelled: 'Cancelled',
  failed: 'Failed', completed: 'Completed',
};
export const executionLabel = (value) => labels[value] ?? value;
export const inferredExecutionError = (verdict) => ['inferred_compilation_error', 'inferred_runtime_error'].includes(verdict);
const verificationLabels = { verified: 'Verified for evaluated cases', partial: 'Partially verified', unavailable: 'Unavailable' };
const gradingLabels = { output_based: 'Output-based practice', verified_execution: 'Verified execution' };
export const gradingMethodLabel = (method) => gradingLabels[method] ?? null;

export function executionVerification(job) {
  if (job.executionVerification) return verificationLabels[job.executionVerification] ?? null;
  if (job.executionVerified === true) return 'Verified';
  if (job.executionVerified === false) return 'Unavailable';
  if (!job.executedCases || job.verifiedCases == null) return null;
  if (job.verifiedCases === job.executedCases) return 'Verified for evaluated cases';
  return job.verifiedCases ? 'Partially verified' : 'Unavailable';
}

export const historyVerdicts = Object.keys(labels).filter((value) => ![
  'queued', 'running', 'execution_completed', 'output_matched', 'output_received_unverified', 'failed', 'completed',
].includes(value));
export const byteSize = (value) => new TextEncoder().encode(value).length;
