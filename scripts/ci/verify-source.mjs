import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
  encoding: 'utf8',
}).split('\0').filter(Boolean);
const credentialPattern = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[A-Z0-9]{16}|mongodb(?:\+srv)?:\/\/[^\s/]+:[^\s/]+@/g;
const fixtureFiles = new Set([
  'server/tests/database.test.js',
  'server/tests/databaseTls.test.js',
  'server/tests/sanitizeDatabaseError.test.js',
]);
const fixtureUris = new Set([
  'mongodb+srv://' + 'private-user:private-password@',
  'mongodb://' + 'private-user:private-password@',
  'mongodb+srv://' + 'synthetic-user:synthetic-password@',
  'mongodb+srv://' + '${username}:${encodedPassword}@',
  'mongodb://' + 'odd-user:bad%escape@',
]);
let fixtureMatches = 0;
for (const name of files) {
  assert.ok(!/(?:^|\/)\.env(?:\.|$)|\.(?:pem|key|p12|pfx)$|(?:^|\/)(?:credentials\.json|service-account[^/]*\.json)$/i.test(name)
    || name === 'client/.env.example' || name === 'server/.env.example', `Unexpected sensitive file: ${name}`);
  const content = await readFile(name, 'utf8');
  if (name === 'server/.env.example') {
    for (const field of ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'JDOODLE_CLIENT_ID', 'JDOODLE_CLIENT_SECRET']) {
      assert.ok(new RegExp(`^${field}=\r?$`, 'm').test(content), `Example must leave ${field} blank`);
    }
  }
  for (const match of content.matchAll(credentialPattern)) {
    const fixture = fixtureFiles.has(name) && fixtureUris.has(match[0]);
    assert.ok(fixture, `Potential credential signature in ${name}`);
    fixtureMatches++;
  }
}
console.log(`Scanned ${files.length} source candidates; ${fixtureMatches} approved synthetic fixture signatures.`);
