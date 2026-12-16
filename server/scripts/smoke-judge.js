import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { configureDns } from '../src/config/dns.js';
import { readConfig } from '../src/config/env.js';
import { createJDoodleProvider, executionResult } from '../src/services/judge/providers.js';
import { beginProviderSmoke, finishProviderSmoke, observeProviderUsage } from '../src/services/judge/queue.js';
import { caseVerdict } from '../src/services/judge/verdicts.js';

const sourceCode = `import java.util.Scanner;
public class Main {
  public static void main(String[] args) {
    Scanner input = new Scanner(System.in);
    System.out.println(input.nextInt() + input.nextInt());
  }
}`;

async function smoke() {
  if (process.argv.length !== 3 || process.argv[2] !== '--live') {
    console.info('Pass --live to reserve and spend up to one JDoodle execution credit.');
    return;
  }
  console.info('JDoodle smoke check. Maximum cost is one execution credit. The usage lookup is free.');
  dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true });
  const config = readConfig();
  if (config.judge.provider !== 'jdoodle' || !config.mongodbUri) {
    throw new Error('judge_not_configured');
  }
  console.info('JDoodle configuration passed validation.', { javaVersionIndex: config.judge.version });
  configureDns(config);
  if (!await connectDatabase(config.mongodbUri, console, { nodeEnv: 'production' })) throw new Error('database_unavailable');
  const adapter = createJDoodleProvider(config.judge);
  let used;
  try {
    used = await observeProviderUsage('jdoodle', adapter);
  } catch (error) {
    if (error.message === 'provider_credentials') throw error;
    throw new Error('usage_unavailable');
  }
  console.info('JDoodle usage endpoint responded.', {
    reportedUsed: used, localDailyLimit: config.judge.dailyCredits,
    remainingUnderLocalLimit: used == null ? null : Math.max(0, config.judge.dailyCredits - used),
  });
  const permit = await beginProviderSmoke(config.judge);
  console.info('Local credits available before reservation.', { remaining: permit.available });
  let result = executionResult('judge_error', { credit: 'uncertain' });
  try {
    const timeoutMs = Math.min(config.judge.requestMs, permit.smokeUntil.getTime() - Date.now() - 1000);
    result = timeoutMs > 0
      ? await adapter.execute({ sourceCode, language: 'java', stdin: '5 7\n', timeoutMs })
      : executionResult('judge_error', { credit: 'none' });
  } finally {
    await finishProviderSmoke(permit, result);
  }
  const expectedOutput = '12';
  const verdict = caseVerdict(result, expectedOutput, config.judge.outputBytes);
  const outputMatched = verdict === 'output_matched' || verdict === 'accepted';
  const actualOutput = result.stdout?.replaceAll(config.judge.clientId, '[redacted]')
    .replaceAll(config.judge.clientSecret, '[redacted]') ?? null;
  console.info({
    apiConnectivityPassed: result.providerRequestSucceeded, providerStatus: result.providerStatus,
    actualOutput, expectedOutput, outputMatched, credit: result.credit,
    diagnostic: result.errorCode,
    executionSuccessVerified: result.status === 'success',
    runtimeMs: result.runtimeMs, memoryKb: result.memoryKb,
    reportedCpuTime: result.reportedMetrics?.cpuTime ?? null,
    reportedMemory: result.reportedMetrics?.memory ?? null,
  });
  if (!result.providerRequestSucceeded || !outputMatched) process.exitCode = 1;
}

const failureMessages = {
  judge_not_configured: 'Enable JDoodle and configure a MongoDB URI in server/.env.',
  database_unavailable: 'The smoke check could not connect to MongoDB.',
  provider_credentials: 'JDoodle did not accept the configured credentials.',
  usage_unavailable: 'The free JDoodle credit lookup failed. No execution request was sent.',
  judge_busy: 'The judge is processing an execution. Retry after it finishes.',
  budget_unavailable: 'A recent usage observation and at least one unreserved credit are required.',
  reset_imminent: 'The daily budget is about to reset. Retry after the reset.',
};

try {
  await smoke();
} catch (error) {
  const fallback = /^Invalid environment configuration\. Check:/.test(error.message)
    ? error.message : 'The smoke check failed. Verify the judge configuration and provider availability.';
  console.error(failureMessages[error.message] ?? fallback);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
