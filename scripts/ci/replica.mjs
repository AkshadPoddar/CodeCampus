import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from '../../server/node_modules/mongoose/index.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const setName = process.env.CODECAMPUS_TEST_REPLICA_SET;
assert.ok(/^\d{4,5}$/.test(port ?? '') && Number(port) <= 65535, 'Select an owned loopback test port');
assert.ok(/^codecampus-ci$|^phase85$/.test(setName ?? ''), 'Select the owned CI or milestone test replica');
const client = new mongoose.mongo.MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, {
  serverSelectionTimeoutMS: 1000,
});
const admin = client.db('admin');
const system = new Set(['admin', 'config', 'local']);

async function waitForHello() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      return await admin.command({ hello: 1 });
    } catch {
      await delay(500);
    }
  }
  throw new Error('Disposable MongoDB did not respond');
}

async function checkEmpty() {
  const { databases } = await admin.command({ listDatabases: 1, nameOnly: true });
  assert.ok(databases.every(({ name }) => system.has(name)), 'Unexpected databases remain on the owned replica');
}

try {
  let hello = await waitForHello();
  if (process.argv[2] === 'initialize') {
    if (!hello.setName) {
      // An uninitialized replica rejects listDatabases until a primary is elected.
      assert.equal(hello.isreplicaset, true, 'Require an uninitialized replica-set process');
      await admin.command({ replSetInitiate: { _id: setName, members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
    } else assert.equal(hello.setName, setName);
    for (let attempt = 0; attempt < 60; attempt++) {
      hello = await waitForHello();
      if (hello.isWritablePrimary && hello.setName === setName) break;
      await delay(500);
    }
  }
  assert.equal(hello.setName, setName);
  assert.equal(hello.isWritablePrimary, true);
  assert.deepEqual(hello.hosts, [`127.0.0.1:${port}`]);
  await checkEmpty();
  if (process.argv[2] === 'initialize') {
    const db = client.db(`codecampus_ci_probe_${randomUUID().replaceAll('-', '')}`);
    const session = client.startSession();
    try {
      await db.createCollection('probe');
      await session.withTransaction(async () => {
        await db.collection('probe').insertOne({ synthetic: true }, { session });
      });
      assert.equal(await db.collection('probe').countDocuments({ synthetic: true }), 1);
      console.log('Replica primary and committed transaction verified.');
    } finally {
      await session.endSession();
      await db.dropDatabase();
    }
    await checkEmpty();
  }
  console.log('Only system databases remain.');
} finally {
  await client.close();
}
