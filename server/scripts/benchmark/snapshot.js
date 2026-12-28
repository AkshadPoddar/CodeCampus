import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import mongoose from 'mongoose';

const evidence = path.resolve(process.argv[2] ?? '');
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
const owner = JSON.parse((await readFile(path.join(evidence, 'ownership.json'), 'utf8')).replace(/^\uFEFF/, ''));
const manifest = JSON.parse(await readFile(path.join(evidence, 'fixtures.json'), 'utf8'));
assert.equal(owner.port, 27984);
assert.equal(owner.set, 'phase83bench');
assert.equal(owner.data, path.resolve('.cache', `phase83-mongo-${owner.run}`));
const action = process.argv[3] ?? 'capture';
assert.ok(['capture', 'restore', 'cleanup'].includes(action));
const selected = process.argv.slice(4);
const client = new mongoose.mongo.MongoClient('mongodb://127.0.0.1:27984/?directConnection=true', { serverSelectionTimeoutMS: 5000 });
await client.connect();
try {
  const admin = client.db('admin');
  const hello = await admin.command({ hello: 1 });
  const { parsed } = await admin.command({ getCmdLineOpts: 1 });
  assert.equal(hello.setName, owner.set); assert.equal(hello.isWritablePrimary, true);
  assert.deepEqual(hello.hosts, ['127.0.0.1:27984']); assert.equal(parsed.storage.dbPath, owner.data);
  assert.equal(parsed.net.bindIp, '127.0.0.1'); assert.equal(parsed.net.port, owner.port);
  assert.equal((await admin.command({ serverStatus: 1 })).pid, owner.pid);
  const allowed = Object.entries(manifest.scenarios).map(([key, fixture]) => {
    assert.equal(fixture.dbName, `b83_${owner.run}_${key}`);
    return fixture.dbName;
  });
  const inventory = (await admin.command({ listDatabases: 1, nameOnly: true })).databases.map(row => row.name);
  assert.ok(inventory.every(name => ['admin', 'config', 'local', ...allowed].includes(name)), 'Unexpected database inventory');
  const hashes = selected.length && action === 'capture' ? JSON.parse(await readFile(path.join(evidence, 'snapshot-hashes.json'), 'utf8')) : {};
  const selectedNames = Object.keys(manifest.scenarios).filter(key => !selected.length || selected.includes(key));
  assert.ok(selected.every(key => selectedNames.includes(key)), 'Unknown scenario');
  for (const key of selectedNames) {
    const fixture = manifest.scenarios[key];
    const db = client.db(fixture.dbName);
    const file = path.join(evidence, `snapshot-${key}.ejson`);
    if (action === 'capture') {
      const snapshot = {};
      for (const [name, recorded] of Object.entries(fixture.collections)) {
        const collection = db.collection(name);
        const documents = await collection.find().sort({ _id: 1 }).toArray();
        assert.equal(documents.length, recorded.count, `${key}/${name}`);
        const indexes = await collection.listIndexes().toArray();
        assert.deepEqual(indexes, recorded.indexes);
        snapshot[name] = { indexes, documents };
      }
      const content = mongoose.mongo.BSON.EJSON.stringify(snapshot, { relaxed: false });
      await writeFile(file, content);
      hashes[key] = createHash('sha256').update(content).digest('hex');
    } else if (action === 'restore') {
      assert.equal((await db.listCollections().toArray()).length, 0, 'Require a fresh scenario database');
      const content = await readFile(file, 'utf8');
      const expectedHashes = JSON.parse(await readFile(path.join(evidence, 'snapshot-hashes.json'), 'utf8'));
      assert.equal(createHash('sha256').update(content).digest('hex'), expectedHashes[key]);
      const snapshot = mongoose.mongo.BSON.EJSON.parse(content);
      for (const [name, { indexes, documents }] of Object.entries(snapshot)) {
        await db.createCollection(name);
        const coll = db.collection(name);
        for (const { key: indexKey, v, ...options } of indexes.filter(index => index.name !== '_id_')) await coll.createIndex(indexKey, options);
        if (documents.length) await coll.insertMany(documents);
        assert.equal(await coll.countDocuments(), fixture.collections[name].count);
      }
    } else {
      await db.dropDatabase();
    }
    console.log(`${action}: ${key}`);
  }
  if (action === 'capture') await writeFile(path.join(evidence, 'snapshot-hashes.json'), JSON.stringify(hashes, null, 2));
  console.log('Final inventory', (await admin.command({ listDatabases: 1, nameOnly: true })).databases.map(row => row.name).sort());
} finally { await client.close(); }
