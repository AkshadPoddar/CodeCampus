import { parseArgs } from 'node:util';
import dotenv from 'dotenv';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { configureDns } from '../src/config/dns.js';
import { readConfig } from '../src/config/env.js';
import { User } from '../src/models/user.model.js';
import { seedPlacementTracks } from './data/seed-tracks.js';

try {
  const { values } = parseArgs({ options: { 'admin-email': { type: 'string' }, 'dry-run': { type: 'boolean' } } });
  const email = z.email().safeParse(values['admin-email']?.trim().toLowerCase());
  if (!values['dry-run'] && !email.success) throw new Error('usage');
  dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true });
  const config = readConfig();
  configureDns(config);
  if (!await connectDatabase(config.mongodbUri)) throw new Error('connection');
  const admin = values['dry-run'] ? null : await User.findOne({ email: email.data, role: 'admin', isActive: true }).select('_id').lean();
  if (!values['dry-run'] && !admin) throw new Error('usage');
  const report = await seedPlacementTracks(admin?._id, { dryRun: values['dry-run'] });
  console.info(report);
  process.exitCode = report.missingSlugs.length || report.invalidReferences.length || report.validationErrors.length ? 1 : 0;
} catch (error) {
  console.error(error.message === 'usage' ? 'Use --dry-run or --admin-email <existing-active-admin-email>.' : 'Track seed stopped. Check database readiness and catalog availability.');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
