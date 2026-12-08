import mongoose from 'mongoose';
import { sanitizeDatabaseError } from '../utils/sanitizeDatabaseError.js';

mongoose.set('bufferCommands', false);

export function isDatabaseReady() {
  return mongoose.connection.readyState === 1;
}

export async function connectDatabase(uri, logger = console, { nodeEnv = process.env.NODE_ENV } = {}) {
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
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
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
