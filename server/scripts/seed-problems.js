import { parseArgs } from 'node:util';
import dotenv from 'dotenv';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { configureDns } from '../src/config/dns.js';
import { readConfig } from '../src/config/env.js';
import { User } from '../src/models/user.model.js';
import { seedStarterProblems } from './data/seed-starter.js';
import { validateStarterDataset } from './data/validate-starter.js';

async function seed() {
  let options;
  try {
    ({ values: options } = parseArgs({ options: { 'admin-email': { type: 'string' }, 'dry-run': { type: 'boolean' } } }));
  } catch {
    return usage();
  }
  const results = await validateStarterDataset();
  console.info(`Validated ${results.problems} problems, ${results.samples} samples and ${results.hidden} hidden cases.`);
  if (options['dry-run']) return 0;
  const email = z.email().safeParse(options['admin-email']?.trim().toLowerCase());
  if (!email.success) return usage();

  dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true });
  const config = readConfig();
  configureDns(config);
  try {
    if (!await connectDatabase(config.mongodbUri, console, { nodeEnv: config.nodeEnv })) return 1;
    const administrator = await User.findOne({ email: email.data, role: 'admin', isActive: true }).select('_id').lean();
    if (!administrator) {
      console.error('Select an existing active administrator with --admin-email.');
      return 1;
    }
    const totals = await seedStarterProblems(administrator._id, {
      onResult: (key, outcome) => console.info(`${outcome.padEnd(11)} ${key}`),
    });
    console.info(totals);
    return totals.failed || totals.conflicting ? 1 : 0;
  } finally {
    await disconnectDatabase();
  }
}

function usage() {
  console.error('Usage: npm.cmd --prefix server run seed:problems -- --admin-email <existing-admin-email>');
  console.error('To validate without connecting, pass --dry-run.');
  return 1;
}

try {
  process.exitCode = await seed();
} catch (error) {
  const safe = error.message.startsWith('Dataset problem ') || error.message.startsWith('Invalid environment configuration.');
  console.error(safe ? error.message : 'Seeding stopped. Check database readiness, indexes, and write permissions.');
  process.exitCode = 1;
}
