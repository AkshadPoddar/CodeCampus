import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const collection = JSON.parse(await readFile(new URL('../postman/CodeCampus.postman_collection.json', import.meta.url), 'utf8'));
const environment = JSON.parse(await readFile(new URL('../postman/CodeCampus.local.postman_environment.json', import.meta.url), 'utf8'));

assert.equal(collection.info.name, 'CodeCampus API');
assert.equal(collection.info.schema, 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json');
assert.equal(collection.item.length, 2);
assert.equal(environment._postman_variable_scope, 'environment');
assert.equal(environment.values.find((value) => value.key === 'baseUrl').value, 'http://localhost:5000');

const paths = ['/api/v1/health', '/api/v1/health/ready'];
for (const [index, item] of collection.item.entries()) {
  assert.equal(item.request.method, 'GET');
  assert.equal(item.request.url.raw, `{{baseUrl}}${paths[index]}`);
  assert.equal(`/${item.request.url.path.join('/')}`, paths[index]);
  const tests = item.event.find((event) => event.listen === 'test');
  assert.ok(tests.script.exec.length > 0);
  new vm.Script(tests.script.exec.join('\n'));
}

console.info('Postman collection/environment structure and test-script syntax passed.');
console.info('This validates export structure, not an actual Postman desktop import.');
