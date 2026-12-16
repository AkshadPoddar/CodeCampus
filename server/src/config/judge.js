import { z } from 'zod';

export const jdoodleDailyLimit = 20;

export const java = Object.freeze({
  id: 'java', label: 'Java', monaco: 'java', entryPoint: 'Main', jdoodleLanguage: 'java', jdoodleVersion: '4',
});

const number = (min, max, fallback) => z.coerce.number().int().min(min).max(max).default(fallback);
const flag = (fallback) => z.enum(['true', 'false']).default(fallback).transform((value) => value === 'true');

export const judgeEnvironment = {
  JUDGE_PROVIDER: z.enum(['disabled', 'mock', 'jdoodle']).default('disabled'),
  JUDGE_ENABLED: flag('false'),
  JDOODLE_CLIENT_ID: z.string().trim().max(256).default(''),
  JDOODLE_CLIENT_SECRET: z.string().trim().max(256).default(''),
  JDOODLE_JAVA_VERSION_INDEX: z.enum(['', java.jdoodleVersion]).default(''),
  JUDGE_DAILY_CREDIT_LIMIT: number(1, jdoodleDailyLimit, jdoodleDailyLimit),
  JUDGE_USER_DAILY_CREDIT_LIMIT: number(1, jdoodleDailyLimit, 10),
  JUDGE_MAX_CONCURRENT_JOBS: number(1, 2, 1),
  JUDGE_MAX_ACTIVE_JOBS_PER_USER: number(1, 3, 1),
  JUDGE_MAX_PENDING_JOBS: number(1, 50, 10),
  JUDGE_REQUEST_TIMEOUT_MS: number(500, 30000, 20000),
  JUDGE_JOB_TIMEOUT_MS: number(1000, 300000, 180000),
  JUDGE_MAX_SOURCE_BYTES: number(1, 32768, 32768),
  JUDGE_MAX_STDIN_BYTES: number(1, 32768, 16384),
  JUDGE_MAX_OUTPUT_BYTES: number(1, 32768, 32768),
  JUDGE_RUN_REQUESTS_PER_MINUTE: number(1, 20, 3),
  JUDGE_SUBMIT_REQUESTS_PER_MINUTE: number(1, 20, 2),
  JUDGE_MAX_SAMPLE_CASES_PER_RUN: number(1, 5, 3),
  JUDGE_MAX_TEST_CASES_PER_SUBMISSION: number(1, 20, 10),
  JUDGE_POLL_INTERVAL_MS: number(500, 10000, 1500),
  JUDGE_WORKER_ENABLED: flag('true'),
};

export function validateJudgeEnvironment(value, context) {
  const invalid = (field) => context.addIssue({ code: 'custom', path: [field], message: 'Invalid judge configuration' });
  if (value.NODE_ENV === 'production' && value.JUDGE_PROVIDER === 'mock') invalid('JUDGE_PROVIDER');
  if (value.JUDGE_ENABLED && value.JUDGE_PROVIDER === 'disabled') invalid('JUDGE_PROVIDER');
  if (value.JUDGE_ENABLED && value.JUDGE_PROVIDER === 'jdoodle') {
    for (const field of ['JDOODLE_CLIENT_ID', 'JDOODLE_CLIENT_SECRET', 'JDOODLE_JAVA_VERSION_INDEX']) {
      if (!value[field]) invalid(field);
    }
  }
  if (value.JUDGE_JOB_TIMEOUT_MS <= value.JUDGE_REQUEST_TIMEOUT_MS) invalid('JUDGE_JOB_TIMEOUT_MS');
}

export function readJudgeConfig(value) {
  return {
    provider: value.JUDGE_ENABLED ? value.JUDGE_PROVIDER : 'disabled',
    clientId: value.JDOODLE_CLIENT_ID,
    clientSecret: value.JDOODLE_CLIENT_SECRET,
    version: value.JDOODLE_JAVA_VERSION_INDEX,
    dailyCredits: value.JUDGE_DAILY_CREDIT_LIMIT,
    userCredits: value.JUDGE_USER_DAILY_CREDIT_LIMIT,
    concurrent: value.JUDGE_MAX_CONCURRENT_JOBS,
    userActive: value.JUDGE_MAX_ACTIVE_JOBS_PER_USER,
    pending: value.JUDGE_MAX_PENDING_JOBS,
    requestMs: value.JUDGE_REQUEST_TIMEOUT_MS,
    jobMs: value.JUDGE_JOB_TIMEOUT_MS,
    sourceBytes: value.JUDGE_MAX_SOURCE_BYTES,
    stdinBytes: value.JUDGE_MAX_STDIN_BYTES,
    outputBytes: value.JUDGE_MAX_OUTPUT_BYTES,
    runsPerMinute: value.JUDGE_RUN_REQUESTS_PER_MINUTE,
    submissionsPerMinute: value.JUDGE_SUBMIT_REQUESTS_PER_MINUTE,
    sampleCases: value.JUDGE_MAX_SAMPLE_CASES_PER_RUN,
    submissionCases: value.JUDGE_MAX_TEST_CASES_PER_SUBMISSION,
    pollMs: value.JUDGE_POLL_INTERVAL_MS,
    worker: value.JUDGE_WORKER_ENABLED,
  };
}
