import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { types } from 'node:util';
import { createContext, Script } from 'node:vm';
import { expect } from 'chai';

// The approved integration folders retain their independently verified coverage.
const coverage = new Map([
  ['Phase 6', [73, 267, 74]],
  ['Milestone 7.2', [68, 331, 73]],
  ['Assessment Management', [42, 196, 46]],
  ['Assessment Discovery', [14, 75, 19]],
  ['Assessment Participation', [9, 46, 9]],
  ['Assessment Sample Admission', [5, 23, 10]],
  ['Assessment Submission Admission', [6, 31, 12]],
  ['Assessment Deadline and Closure', [5, 26, 10]],
  ['Assessment Execution Settlement', [5, 28, 10]],
  ['Result Preview', [15, 80, 36]],
  ['Finalize Results', [5, 31, 10]],
  ['Leaderboard Before Release', [4, 18, 8]],
  ['Release Results', [6, 39, 12]],
  ['Leaderboard After Release', [5, 27, 10]],
  ['Coordinator Analytics', [29, 166, 30]],
]);

function enumerate(node, ancestors = []) {
  return [{ node, ancestors }, ...(node.item ?? []).flatMap((item) => enumerate(item, [...ancestors, node]))];
}

function variables(entries = []) {
  const values = new Map(entries.filter((item) => item.enabled !== false).map(({ key, value }) => [key, value]));
  const original = new Map(entries.map((item) => [item.key, item]));
  return {
    get: (key) => values.get(key),
    set: (key, value) => { values.set(key, value); },
    unset: (key) => { values.delete(key); },
    entries() {
      const updated = [];
      for (const [key, item] of original) {
        if (values.has(key)) updated.push({ ...item, value: values.get(key), enabled: true });
        else if (item.enabled === false) updated.push(item);
      }
      for (const [key, value] of values) {
        if (!original.has(key)) updated.push({ key, value, enabled: true });
      }
      return updated;
    },
  };
}

function substitute(value, lookup) {
  assert.equal(typeof value, 'string', 'Expected a collection string value');
  return value.replace(/\{\{([^{}]+)\}\}/g, (_match, key) => {
    const resolved = lookup(key);
    assert.notEqual(resolved, undefined, `Unresolved collection variable: ${key}`);
    return String(resolved);
  });
}

async function runScript(event, pm, timeoutMs, requestName) {
  assert.ok(!event.disabled && event.script?.type === 'text/javascript'
    && Array.isArray(event.script.exec), 'Unsupported collection script');
  // These are trusted, versioned repository test scripts. The VM bounds synchronous
  // execution and exposes the supported APIs, but is not an untrusted-code sandbox.
  const timers = [];
  const deadline = Date.now() + timeoutMs;
  const context = createContext({
    pm,
    setTimeout(callback, duration = 0) {
      assert.equal(typeof callback, 'function');
      assert.ok(Number.isFinite(duration) && duration >= 0, 'Invalid script timer');
      timers.push({ callback, time: Date.now() + duration });
    },
  }, { codeGeneration: { strings: false, wasm: false } });
  const run = (script) => {
    const remaining = deadline - Date.now();
    assert.ok(remaining > 0, `Script deadline exceeded: ${requestName}`);
    const result = script.runInContext(context, { timeout: remaining });
    assert.ok(!types.isPromise(result), 'Asynchronous script expressions are unsupported');
  };
  run(new Script(event.script.exec.join('\n'), { filename: 'collection-script.js' }));
  while (timers.length) {
    timers.sort((a, b) => a.time - b.time);
    const timer = timers.shift();
    assert.ok(timer.time < deadline, 'Collection script timer exceeds deadline');
    await delay(Math.max(0, timer.time - Date.now()));
    context.timerCallback = timer.callback;
    run(new Script('timerCallback()'));
    delete context.timerCallback;
  }
}

function requestOptions(request, lookup, origin, timeoutMs) {
  assert.ok(['GET', 'POST', 'PATCH', 'DELETE'].includes(request.method), 'Unsupported HTTP method');
  const url = new URL(substitute(request.url?.raw, lookup));
  assert.ok(url.origin === origin && !url.username && !url.password && !url.hash
    && url.pathname.startsWith('/api/v1/'), 'Collection requests must stay on the owned loopback API');
  // The selected integration folders authenticate with bearer tokens, and do not
  // use cookie-jar-dependent refresh or logout. Those are covered by browser tests.
  assert.ok(!['/api/v1/auth/refresh', '/api/v1/auth/logout'].includes(url.pathname),
    'Cookie-jar flows require a browser or another approved runner');
  const headers = new Headers();
  for (const header of request.header ?? []) {
    if (header.disabled) continue;
    assert.ok(!['cookie', 'host', 'authorization'].includes(header.key.toLowerCase()), 'Unsupported explicit request header');
    headers.append(header.key, substitute(header.value, lookup));
  }
  if (request.auth?.type === 'bearer') {
    const token = request.auth.bearer?.find(({ key }) => key === 'token')?.value;
    headers.set('Authorization', 'Bearer ' + substitute(token, lookup));
  } else {
    assert.equal(request.auth?.type, 'noauth', 'Unsupported collection authentication');
  }
  let body;
  if (request.body) {
    assert.equal(request.body.mode, 'raw', 'Unsupported request body mode');
    assert.notEqual(request.method, 'GET', 'GET body is unsupported');
    body = substitute(request.body.raw, lookup);
  }
  return { url, options: { method: request.method, headers, body, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) } };
}

export async function runCollection({ collection, environment, folder, timeoutRequest = 15000, timeoutScript = 15000 }) {
  const selected = enumerate(collection).filter(({ node }) => node.name === folder && Array.isArray(node.item));
  assert.equal(selected.length, 1, 'Select exactly one integration folder');
  const requests = enumerate(selected[0].node, selected[0].ancestors).filter(({ node }) => node.request);
  assert.ok(requests.length > 0, 'Empty integration folder');
  const stats = Object.fromEntries(['requests', 'assertions', 'testScripts', 'prerequestScripts']
    .map((name) => [name, { total: 0, failed: 0, pending: 0 }]));
  const failures = [];
  const env = variables(environment.values);
  const local = variables();
  const collectionVariables = variables(collection.variable);
  const lookup = (key) => local.get(key) ?? env.get(key) ?? collectionVariables.get(key);
  const base = env.get('baseUrl');
  assert.match(base ?? '', /^http:\/\/127\.0\.0\.1:\d{4,5}$/, 'Require an isolated loopback fixture URL');
  const origin = new URL(base).origin;

  for (const { node, ancestors } of requests) {
    const events = [...ancestors, node].flatMap((entry) => entry.event ?? []);
    assert.ok(events.every(({ listen }) => ['prerequest', 'test'].includes(listen)), 'Unsupported event kind');
    const pm = {
      environment: env,
      collectionVariables,
      variables: { get: lookup, set: local.set, unset: local.unset },
      execution: { skipRequest() { throw new Error('Isolated fixture guard rejected request'); } },
      expect,
      test(name, callback) {
        stats.assertions.total++;
        try {
          assert.equal(typeof callback, 'function', 'Expected a test callback');
          assert.ok(!types.isPromise(callback()), 'Asynchronous tests are unsupported');
        } catch (error) {
          stats.assertions.failed++;
          failures.push({ source: { name: node.name }, error: { message: `${name} (${error.name})` } });
        }
      },
    };

    for (const event of events.filter(({ listen }) => listen === 'prerequest')) {
      stats.prerequestScripts.total++;
      await runScript(event, pm, timeoutScript, node.name);
    }
    const { url, options } = requestOptions(node.request, lookup, origin, timeoutRequest);
    stats.requests.total++;
    const response = await fetch(url, options);
    const text = await response.text();
    pm.response = {
      code: response.status,
      headers: { get: (name) => response.headers.get(name) ?? undefined },
      text: () => text,
      json: () => JSON.parse(text),
      to: { have: { status: (expected) => expect(response.status).to.equal(expected) } },
    };
    for (const event of events.filter(({ listen }) => listen === 'test')) {
      stats.testScripts.total++;
      await runScript(event, pm, timeoutScript, node.name);
    }
  }

  const expected = coverage.get(folder);
  if (expected) {
    assert.deepEqual([stats.requests.total, stats.assertions.total, stats.prerequestScripts.total], expected,
      `Integration coverage changed: ${folder}`);
    assert.equal(stats.testScripts.total, expected[0], 'Test script coverage changed');
  }
  // Carry updated environment variables into the next fixture folder without logging values.
  return { run: { stats, failures }, environment: { ...environment, values: env.entries() } };
}
