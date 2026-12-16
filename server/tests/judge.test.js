import { describe, expect, it, vi } from 'vitest';
import { readConfig } from '../src/config/env.js';
import { budgetWindow, remainingCredits } from '../src/services/judge/budget.js';
import { createJDoodleProvider, createMockProvider, executionResult } from '../src/services/judge/providers.js';
import { caseVerdict, normalizeOutput } from '../src/services/judge/verdicts.js';
import { historySchema, idempotencyKeySchema, runSchema, submitSchema } from '../src/validators/execution.validator.js';
import { authEnvironment } from './helpers/authConfig.js';

const config = { clientId: 'test-client', clientSecret: 'test-secret', version: '4', requestMs: 20, outputBytes: 32 };
const program = { sourceCode: 'public class Main {}', stdin: '5 7', language: 'java' };
const response = (body, status = 200) => new Response(JSON.stringify(body), { status });
const divideByZero = 'Exception in thread "main" java.lang.ArithmeticException: / by zero\n\tat Main.main(Main.java:10)';
const compilerDiagnostic = ["Main.java:4: error: ';' expected", '    int count = 1', '                 ^', '1 error'].join('\n');

describe('judge configuration and requests', () => {
  it('defaults to disabled, requires live credentials and rejects mock in production', () => {
    expect(readConfig(authEnvironment).judge).toMatchObject({ provider: 'disabled', dailyCredits: 20 });
    expect(() => readConfig({ ...authEnvironment, JUDGE_ENABLED: 'true', JUDGE_PROVIDER: 'jdoodle' }))
      .toThrow(/JDOODLE_CLIENT_ID.*JDOODLE_CLIENT_SECRET.*JDOODLE_JAVA_VERSION_INDEX/);
    expect(() => readConfig({ ...authEnvironment, NODE_ENV: 'production', JUDGE_PROVIDER: 'mock' })).toThrow(/JUDGE_PROVIDER/);
    expect(readConfig({
      ...authEnvironment, JUDGE_ENABLED: 'true', JUDGE_PROVIDER: 'jdoodle',
      JDOODLE_CLIENT_ID: config.clientId, JDOODLE_CLIENT_SECRET: config.clientSecret, JDOODLE_JAVA_VERSION_INDEX: '4',
    }).judge).toMatchObject({ provider: 'jdoodle', version: '4' });
  });

  it.each([
    ['JUDGE_DAILY_CREDIT_LIMIT', '21'], ['JUDGE_JOB_TIMEOUT_MS', '1000'],
    ['JUDGE_MAX_CONCURRENT_JOBS', '3'], ['JUDGE_ENABLED', 'yes'], ['JDOODLE_JAVA_VERSION_INDEX', '5'],
  ])('rejects invalid configuration %s', (field, value) => {
    expect(() => readConfig({ ...authEnvironment, [field]: value })).toThrow(field);
  });

  it('validates modes, keys, pagination, and the request field allowlist', () => {
    expect(runSchema.parse({ ...program, mode: 'custom' })).toEqual({ ...program, mode: 'custom' });
    const { stdin, ...source } = program;
    expect(runSchema.safeParse({ ...source, mode: 'sample' }).success).toBe(false);
    expect(runSchema.safeParse({ ...source, mode: 'all_samples', expectedOutput: stdin }).success).toBe(false);
    expect(submitSchema.safeParse({ ...source, verdict: 'accepted' }).success).toBe(false);
    expect(submitSchema.safeParse({ ...source, sourceCode: '   ' }).success).toBe(false);
    expect(submitSchema.safeParse({ ...source, language: 'python' }).success).toBe(false);
    expect(idempotencyKeySchema.safeParse('test key').success).toBe(false);
    expect(historySchema.parse({ page: '2', limit: '5' })).toEqual({ page: 2, limit: 5 });
    expect(historySchema.safeParse({ limit: '51' }).success).toBe(false);
  });
});

describe('JDoodle REST adapter', () => {
  it('uses the fixed Java contract and keeps output unverified without a documented success field', async () => {
    const fetchResponse = vi.fn().mockResolvedValue(response({
      statusCode: 200, output: '12\n', cpuTime: '0.02', memory: '1024', assumedExitCode: 0,
    }));
    const result = await createJDoodleProvider(config, fetchResponse).execute({ ...program, url: 'https://ignored.example' });
    const [url, options] = fetchResponse.mock.calls[0];
    expect(url).toBe('https://api.jdoodle.com/v1/execute');
    expect(options).toMatchObject({ method: 'POST', redirect: 'error' });
    expect(JSON.parse(options.body)).toEqual({
      clientId: config.clientId, clientSecret: config.clientSecret,
      script: program.sourceCode, stdin: '5 7', language: 'java', versionIndex: '4',
    });
    expect(result).toMatchObject({
      status: 'unverified', exitCode: null, stdout: '12\n', runtimeMs: null, memoryKb: null, providerRequestSucceeded: true,
      reportedMetrics: { cpuTime: 0.02, memory: 1024 }, credit: 'consumed',
    });
    expect(caseVerdict(result, '12', 32)).toBe('output_matched');
  });

  it.each([
    'Main.java:4: error: illegal start of expression', "Main.java:4: error: ';' expected",
    'class Other is public, should be declared in a file named Other.java',
    'java.lang.ArithmeticException: / by zero', 'java.lang.ArrayIndexOutOfBoundsException',
    'java.lang.NullPointerException', 'Timed out', 'java.util.InputMismatchException',
    '12\nException in thread "main" java.lang.RuntimeException',
    'Exception in thread "main" java.lang.ArithmeticException: / by zero',
    'Notes: StackOverflowError and NumberFormatException',
    'Main.java:2: error: example\n1 error',
  ])('keeps ambiguous diagnostic %s visible without classifying it as a verified failure', async (output) => {
    const adapter = createJDoodleProvider({ ...config, outputBytes: 1024 }, async () => response({ statusCode: 200, output }));
    const result = await adapter.execute(program);
    expect(result).toMatchObject({ status: 'unverified', stdout: output, stderr: null, compileOutput: null });
    expect(caseVerdict(result, '12', Buffer.byteLength(output))).toBe('output_differs');
  });

  it.each([
    divideByZero,
    'Exception in thread "main" java.lang.NullPointerException\nat Main.main(Main.java:7)',
    '12\r\nException in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds\r\n\tat Main.main(Main.java:8)',
    'Exception in thread "main" java.lang.NumberFormatException: For input string: "abc"\n'
      + '\tat java.base/java.lang.Integer.parseInt(Integer.java:668)\n\tat Main.main(Main.java:5)',
    'Exception in thread "main" java.lang.StackOverflowError\n\tat Main.call(Main.java:3)\n\tat Main.call(Main.java:3)',
  ])('infers a runtime error from a Java stack trace without claiming verification %#', async (output) => {
    const adapter = createJDoodleProvider({ ...config, outputBytes: 1024 }, async () => response({ statusCode: 200, output }));
    const result = await adapter.execute(program);
    expect(result).toMatchObject({ status: 'unverified', exitCode: null, credit: 'consumed', stdout: output });
    expect(caseVerdict(result, '12', 1024)).toBe('inferred_runtime_error');
    expect(caseVerdict(result, undefined, 1024)).toBe('inferred_runtime_error');
  });

  it('infers compilation failure from a javac source diagnostic without using compile-only fields', async () => {
    const adapter = createJDoodleProvider({ ...config, outputBytes: 1024 },
      async () => response({ statusCode: 200, output: compilerDiagnostic, compilationStatus: 0 }));
    const result = await adapter.execute(program);
    expect(result).toMatchObject({ status: 'unverified', stdout: compilerDiagnostic });
    expect(caseVerdict(result, '12', 1024)).toBe('inferred_compilation_error');
  });

  it.each([divideByZero, compilerDiagnostic])('matches expected text even when it looks like a Java diagnostic %#', async (output) => {
    const adapter = createJDoodleProvider({ ...config, outputBytes: 1024 }, async () => response({ statusCode: 200, output }));
    const result = await adapter.execute(program);
    expect(caseVerdict(result, output + '\n', 1024)).toBe('output_matched');
  });

  it('keeps printed exception text with a regular output suffix and uses structured provider errors first', async () => {
    const output = divideByZero + '\nExample finished';
    const adapter = createJDoodleProvider({ ...config, outputBytes: 1024 },
      async () => response({ statusCode: 200, output }));
    expect(caseVerdict(await adapter.execute(program), undefined, 1024)).toBe('output_received_unverified');
    const refused = createJDoodleProvider({ ...config, outputBytes: 1024 },
      async () => response({ statusCode: 429, error: divideByZero }));
    const result = await refused.execute(program);
    expect(result).toMatchObject({ status: 'quota_exceeded', credit: 'none', stdout: null });
    expect(caseVerdict(result, '12', 1024)).toBe('quota_exceeded');
  });

  it('accepts the live response shape with a null error and keeps its output unverified', async () => {
    const adapter = createJDoodleProvider(config, async () => response({
      statusCode: 200, output: '12\n', error: null, memory: '1024', cpuTime: '0.02',
      compilationStatus: null, isExecutionSuccess: true,
    }));
    const result = await adapter.execute(program);
    expect(result).toMatchObject({ providerStatus: 200, status: 'unverified', stdout: '12\n', credit: 'consumed' });
    expect(caseVerdict(result, '12', 32)).toBe('output_matched');
  });

  it.each([
    [{ output: '', cpuTime: '0.11', memory: 33912 }, { cpuTime: 0.11, memory: 33912 }],
    [{ output: '', cpuTime: 0, memory: '0' }, { cpuTime: 0, memory: 0 }],
    [{ output: '', cpuTime: -1, memory: 'NaN' }, { cpuTime: null, memory: null }],
    [{ output: '', cpuTime: null, memory: '' }, { cpuTime: null, memory: null }],
    [{ output: '' }, { cpuTime: null, memory: null }],
  ])('handles empty output and validates reported metrics in %j', async (body, reportedMetrics) => {
    const adapter = createJDoodleProvider(config, async () => response({ statusCode: 200, ...body }));
    const result = await adapter.execute(program);
    expect(result).toMatchObject({ stdout: '', reportedMetrics, runtimeMs: null, memoryKb: null });
    expect(caseVerdict(result, '', 32)).toBe('output_matched');
    expect(caseVerdict(result, '12', 32)).toBe('output_differs');
    expect(caseVerdict(result, undefined, 32)).toBe('output_received_unverified');
  });

  it.each([
    [401, 401, 'judge_error', 'none'], [403, 403, 'judge_error', 'none'], [200, 401, 'judge_error', 'none'],
    [429, 429, 'quota_exceeded', 'none'], [200, 429, 'quota_exceeded', 'none'], [503, 503, 'judge_error', 'uncertain'],
  ])('classifies HTTP %s / provider %s and discards error content', async (http, statusCode, status, credit) => {
    const adapter = createJDoodleProvider(config, async () => response({ statusCode, error: 'test-secret' }, http));
    const result = await adapter.execute(program);
    expect(result).toMatchObject({ status, credit, stdout: null });
    expect(JSON.stringify(result)).not.toContain('test-secret');
  });

  it('bounds streams and rejects missing, truncated, or contradictory responses', async () => {
    for (const getResponse of [
      () => new Response('{"statusCode":200,"output":"12"'),
      () => response({ statusCode: 200 }),
      () => response({ statusCode: 200, output: '12', error: 'unexpected' }),
      () => response({ statusCode: 200, output: 'x'.repeat(5000) }),
    ]) {
      expect(await createJDoodleProvider(config, async () => getResponse()).execute(program))
        .toMatchObject({ status: 'judge_error', credit: 'uncertain', stdout: null });
    }
    const adapter = createJDoodleProvider(config, async () => response({ statusCode: 200, output: 'é'.repeat(17) }));
    expect(await adapter.execute(program)).toMatchObject({ status: 'output_limit_exceeded', stdout: null });
  });

  it('classifies request timeouts and transport errors conservatively', async () => {
    const adapter = createJDoodleProvider(config, async (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }));
    expect(await adapter.execute(program)).toMatchObject({ status: 'judge_error', errorCode: 'provider_timeout', credit: 'uncertain' });
    const offline = createJDoodleProvider(config, async () => { throw new TypeError('test-secret'); });
    expect(await offline.execute(program)).toMatchObject({ status: 'judge_error', errorCode: 'provider_response', credit: 'uncertain' });
  });

  it('reads a bounded numeric credit-spent response', async () => {
    const fetchResponse = vi.fn().mockResolvedValue(response({ used: 3 }));
    expect(await createJDoodleProvider(config, fetchResponse).getUsage()).toBe(3);
    expect(fetchResponse.mock.calls[0][0]).toBe('https://api.jdoodle.com/v1/credit-spent');
  });

  it('keeps the default mock fixture independent of the input and accepts injected verdict fixtures', async () => {
    expect(await createMockProvider().execute({ ...program, stdin: '999' })).toMatchObject({ status: 'success', stdout: '12\n' });
    const adapter = createMockProvider(() => executionResult('compilation_error', { compileOutput: 'fixture' }));
    expect(await adapter.execute(program)).toMatchObject({ status: 'compilation_error' });
  });
});

describe('output comparison and credit windows', () => {
  it.each([
    ['12', '12', 'accepted'], ['12\r\n', '12', 'accepted'], ['a \t\nb\t\n', 'a\nb', 'accepted'],
    ['a  b', 'a b', 'wrong_answer'], ['A', 'a', 'wrong_answer'], ['', '\n', 'accepted'],
    ['a\n\nb', 'a\nb', 'wrong_answer'], ['a\nb', 'b\na', 'wrong_answer'],
    ['a\n\n', 'a\n', 'wrong_answer'], ['a\rb', 'a\nb', 'wrong_answer'],
    ['012', undefined, 'execution_completed'], ['012', '12', 'wrong_answer'],
  ])('compares %j with %j', (stdout, expected, verdict) => {
    expect(caseVerdict(executionResult('success', { stdout }), expected, 32)).toBe(verdict);
  });

  it('preserves verified failure metadata and disallows oversized or truncated success', () => {
    expect(normalizeOutput('  a\t b \t\r\n')).toBe('  a\t b');
    expect(normalizeOutput('a \rb')).toBe('a \rb');
    expect(caseVerdict(executionResult('success', { stdout: 'éé' }), 'éé', 3)).toBe('output_limit_exceeded');
    expect(caseVerdict(executionResult('success', { stdout: '12', truncated: true }), '12', 32)).toBe('output_limit_exceeded');
    expect(caseVerdict(executionResult('unverified', { stdout: '12', truncated: true }), '12', 32)).toBe('output_limit_exceeded');
    for (const status of ['accepted_output_based', 'wrong_answer_output_based']) {
      expect(caseVerdict(executionResult(status, { stdout: '12' }), '12', 32)).toBe('judge_error');
    }
    expect(caseVerdict(executionResult('success'), '', 3)).toBe('judge_error');
    for (const status of ['compilation_error', 'runtime_error', 'time_limit_exceeded', 'memory_limit_exceeded', 'quota_exceeded']) {
      expect(caseVerdict(executionResult(status), '', 3)).toBe(status);
    }
  });

  it('uses the JDoodle reset and conservatively counts observed and uncertain credits', () => {
    const before = budgetWindow('jdoodle', new Date('2026-12-11T23:54:59.999Z'));
    const after = budgetWindow('jdoodle', new Date('2026-12-11T23:55:00.000Z'));
    expect(before.end.toISOString()).toBe('2026-12-11T23:55:00.000Z');
    expect(after.end.toISOString()).toBe('2026-12-12T23:55:00.000Z');
    expect(before.key).not.toBe(after.key);
    expect(remainingCredits(20, { consumed: 5, uncertain: 1, reserved: 2, externalEstimate: 4, reported: 8 })).toBe(8);
    expect(remainingCredits(20, { blocked: true })).toBe(0);
  });
});
