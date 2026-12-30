import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { runCollection } from './collection-runner.mjs';

const script = (listen, ...exec) => ({ listen, script: { type: 'text/javascript', exec } });
const request = (name, raw, events, auth = { type: 'noauth' }) => ({
  name, request: { method: 'GET', auth, url: { raw } }, event: events,
});
const bearer = { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}' }] };

async function fixture(t) {
  const received = [];
  const server = createServer((req, res) => {
    received.push({ url: req.url, authorization: req.headers.authorization });
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ token: 'synthetic-token', success: true }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); });
  return {
    received,
    environment: { values: [{ key: 'baseUrl', value: `http://127.0.0.1:${server.address().port}` }] },
  };
}

test('executes inherited scripts, collection and environment variables, real HTTP, ordered bearer requests and Chai assertions', async (t) => {
  const { received, environment } = await fixture(t);
  environment.values.push({ key: 'token', value: '', type: 'secret', enabled: true },
    { key: 'disabled', value: 'synthetic-disabled', enabled: false });
  const collection = {
    variable: [{ key: 'path', value: 'first' }],
    item: [{ name: 'fixture', event: [script('prerequest', "pm.variables.set('prefix', pm.collectionVariables.get('path'));")], item: [
      request('first', '{{baseUrl}}/api/v1/{{prefix}}', [
        script('prerequest', 'setTimeout(() => {}, 5);'),
        script('test', "pm.test('response', () => { pm.response.to.have.status(200); pm.expect(pm.response.json()).to.deep.equal({ token: 'synthetic-token', success: true }); });",
          "pm.environment.set('token', pm.response.json().token);"),
      ]),
      request('second', '{{baseUrl}}/api/v1/second', [
        script('test', "pm.test('response headers', () => pm.expect(pm.response.headers.get('Cache-Control')).to.equal('no-store'));"),
      ], bearer),
    ] }],
  };
  const summary = await runCollection({ collection, environment, folder: 'fixture' });
  assert.deepEqual(received, [{ url: '/api/v1/first', authorization: undefined },
    { url: '/api/v1/second', authorization: 'Bearer synthetic-token' }]);
  assert.deepEqual(summary.run.stats, {
    requests: { total: 2, failed: 0, pending: 0 }, assertions: { total: 2, failed: 0, pending: 0 },
    testScripts: { total: 2, failed: 0, pending: 0 }, prerequestScripts: { total: 3, failed: 0, pending: 0 },
  });
  assert.deepEqual(summary.environment.values.find((row) => row.key === 'token'),
    { key: 'token', value: 'synthetic-token', type: 'secret', enabled: true });
  assert.deepEqual(summary.environment.values.find((row) => row.key === 'disabled'),
    { key: 'disabled', value: 'synthetic-disabled', enabled: false });
});

test('records failing real assertions while continuing to report remaining assertions', async (t) => {
  const { environment } = await fixture(t);
  const collection = { item: [{ name: 'fixture', item: [
    request('assertion failure', '{{baseUrl}}/api/v1/fail', [
      script('test', "pm.test('incorrect status', () => pm.response.to.have.status(201));",
        "pm.test('actual status', () => pm.response.to.have.status(200));"),
    ]),
  ] }] };
  const summary = await runCollection({ collection, environment, folder: 'fixture' });
  assert.deepEqual(summary.run.stats.assertions, { total: 2, failed: 1, pending: 0 });
  assert.equal(summary.run.failures[0].error.message, 'incorrect status (AssertionError)');
});

test('fixture skip, missing variables, external targets, unsupported auth and overlong timers fail closed', async (t) => {
  const { received, environment } = await fixture(t);
  for (const [candidate, error] of [
    [request('guard', '{{baseUrl}}/api/v1/guard', [script('prerequest', 'pm.execution.skipRequest();')]), /fixture guard/],
    [request('missing', '{{baseUrl}}/api/v1/{{missing}}', []), /Unresolved collection variable/],
    [request('foreign', 'http://192.0.2.1/api/v1/foreign', []), /owned loopback/],
    [request('unsupported', '{{baseUrl}}/api/v1/unsupported', [], { type: 'basic' }), /Unsupported collection authentication/],
    [request('timeout', '{{baseUrl}}/api/v1/timeout', [script('prerequest', 'setTimeout(() => {}, 2000);')]), /timer exceeds deadline/],
  ]) {
    const collection = { item: [{ name: 'fixture', item: [candidate] }] };
    await assert.rejects(runCollection({ collection, environment, folder: 'fixture', timeoutScript: 1000 }), error);
  }
  assert.equal(received.length, 0);
});
