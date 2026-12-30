import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';

const directory = resolve(process.argv[2] || 'client/dist');
const manifest = [];
const secretNames = /JWT_(?:ACCESS|REFRESH)_SECRET|JDOODLE_CLIENT_(?:ID|SECRET)|MONGODB_URI|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|mongodb(?:\+srv)?:\/\/[^\s/]+:[^\s/]+@/i;

async function scan(folder) {
  for (const item of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, item.name);
    assert.ok(!item.isSymbolicLink() && !/^\.env(?:\.|$)|\.(?:pem|key|p12|pfx)$/i.test(item.name), 'Unexpected release file');
    if (item.isDirectory()) await scan(path);
    else {
      const bytes = await readFile(path);
      assert.ok(!secretNames.test(bytes.toString('utf8')), `Sensitive configuration marker in ${relative(directory, path)}`);
      manifest.push(`${createHash('sha256').update(bytes).digest('hex')}  ${relative(directory, path).replaceAll('\\', '/')}`);
    }
  }
}

await scan(directory);
assert.ok(manifest.some((entry) => entry.endsWith('  index.html')), 'Missing release index');
await writeFile(process.argv[3] || 'release-sha256.txt', manifest.sort().join('\n') + '\n');
console.log(`Scanned and fingerprinted ${manifest.length} release files.`);
