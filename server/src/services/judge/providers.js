import { z } from 'zod';
import { java } from '../../config/judge.js';

const baseUrl = 'https://api.jdoodle.com/v1';
const metric = z.union([z.number(), z.string().max(32)]).optional().catch(undefined);
const responseSchema = z.object({
  statusCode: z.number().int(),
  output: z.string().optional(),
  error: z.string().nullish(),
  cpuTime: metric,
  memory: metric,
});
const usageSchema = z.object({ used: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER) });

export function executionResult(status, fields = {}) {
  return {
    status, stdout: null, stderr: null, compileOutput: null, runtimeMs: null, memoryKb: null,
    exitCode: null, providerStatus: null, providerExecutionId: null, errorCode: null, credit: 'consumed',
    providerRequestSucceeded: false, ...fields,
  };
}

function reportedMetric(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+(?:\.\d+)?$/.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

async function boundedJson(response, maxBytes) {
  if (!response.body) throw new Error('empty_body');
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new Error('response_size');
      }
      chunks.push(value);
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes)));
  } finally {
    reader.releaseLock();
  }
}

export function createJDoodleProvider(config, fetchResponse = fetch) {
  async function post(path, body, timeoutMs, signal) {
    const timeout = AbortSignal.timeout(timeoutMs);
    return fetchResponse(`${baseUrl}/${path}`, {
      method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ clientId: config.clientId, clientSecret: config.clientSecret, ...body }),
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    });
  }

  const denied = (status) => {
    if (status === 429) return executionResult('quota_exceeded', { credit: 'none', providerStatus: status });
    if (status === 401 || status === 403) {
      return executionResult('judge_error', { credit: 'none', errorCode: 'provider_credentials', providerStatus: status });
    }
    return executionResult('judge_error', { credit: 'uncertain', errorCode: 'provider_response', providerStatus: status });
  };

  return {
    async execute({ sourceCode, stdin, language, signal, timeoutMs = config.requestMs }) {
      if (language !== java.id) return executionResult('judge_error', { credit: 'none', errorCode: 'unsupported_language' });
      try {
        const result = await post('execute', {
          script: sourceCode, stdin, language: java.jdoodleLanguage, versionIndex: config.version,
        }, timeoutMs, signal);
        if (!result.ok) {
          await result.body?.cancel().catch(() => {});
          return denied(result.status);
        }
        const payload = responseSchema.parse(await boundedJson(result, config.outputBytes * 6 + 4096));
        if (payload.statusCode !== 200) return denied(payload.statusCode);
        if (typeof payload.output !== 'string' || typeof payload.error === 'string') {
          return executionResult('judge_error', { credit: 'uncertain', errorCode: 'provider_response' });
        }
        const acceptedRequest = { providerStatus: payload.statusCode, providerRequestSucceeded: true };
        if (Buffer.byteLength(payload.output) > config.outputBytes) {
          return executionResult('output_limit_exceeded', acceptedRequest);
        }
        // Ordinary runs return mixed output. JDoodle documents compilationStatus only for compileOnly.
        return executionResult('unverified', {
          ...acceptedRequest, stdout: payload.output,
          // The REST reference identifies the metrics without specifying their units.
          reportedMetrics: { cpuTime: reportedMetric(payload.cpuTime), memory: reportedMetric(payload.memory) },
        });
      } catch (error) {
        const errorCode = ['TimeoutError', 'AbortError'].includes(error.name) ? 'provider_timeout' : 'provider_response';
        return executionResult('judge_error', { credit: 'uncertain', errorCode });
      }
    },
    async getUsage(signal) {
      const result = await post('credit-spent', {}, config.requestMs, signal);
      if (!result.ok) {
        await result.body?.cancel().catch(() => {});
        const reason = denied(result.status).errorCode;
        throw new Error(reason === 'provider_credentials' ? reason : 'usage_unavailable');
      }
      return usageSchema.parse(await boundedJson(result, 4096)).used;
    },
  };
}

export function createMockProvider(fixture = () => executionResult('success', { stdout: '12\n' })) {
  return { execute: fixture };
}

export function createJudgeProvider(config) {
  if (config.provider === 'jdoodle') return createJDoodleProvider(config);
  if (config.provider === 'mock') return createMockProvider();
  return null;
}
