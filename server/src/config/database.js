import mongoose from 'mongoose';
import { hasSecureDatabaseTls, productionTlsOptions } from './databaseTls.js';
import { sanitizeDatabaseError } from '../utils/sanitizeDatabaseError.js';

mongoose.set('bufferCommands', false);

export function isDatabaseReady() {
  return mongoose.connection.readyState === 1;
}

export async function provisionDatabaseIndexes({ requireReplicaSet = false } = {}) {
  if (requireReplicaSet) {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) {
      throw new Error('A writable replica-set primary is required.');
    }
  }
  // Index creation is additive and must finish before the runtime accepts protected traffic.
  for (const model of Object.values(mongoose.connection.models)) {
    await model.createCollection();
    await model.createIndexes();
  }
}

export async function connectDatabase(uri, logger = console, { nodeEnv = process.env.NODE_ENV } = {}) {
  if (nodeEnv === 'production') {
    if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
      logger.error('[database] TLS verification required. Check NODE_TLS_REJECT_UNAUTHORIZED.');
      return false;
    }
    if (!hasSecureDatabaseTls(uri)) {
      logger.error('[database] Validated TLS required in production. Check MONGODB_URI.');
      return false;
    }
  }
  if (!uri) {
    logger.warn('[database] MONGODB_URI is empty. API health is available; database readiness is unavailable.');
    return false;
  }

  mongoose.connection.on('disconnected', () => {
    logger.warn('[database] Disconnected. Database readiness is unavailable.');
  });
  mongoose.connection.on('reconnected', () => {
    logger.info('[database] Reconnected.');
  });
  function logFailure(message, error) {
    if (nodeEnv === 'development') {
      logger.error(message, sanitizeDatabaseError(error, uri));
    } else {
      logger.error(message);
    }
  }

  mongoose.connection.on('error', (error) => {
    logFailure('[database] Connection error. Check database credentials, network access, and Atlas availability.', error);
  });

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      ...(nodeEnv === 'production' ? productionTlsOptions : {}),
    });
    logger.info('[database] Connected successfully.');
    return true;
  } catch (error) {
    logFailure('[database] Initial connection failed. Correct the configuration and restart the server.', error);
    return false;
  }
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
