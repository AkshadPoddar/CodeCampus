import { z } from 'zod';
import { isIP } from 'node:net';
import mongoose from 'mongoose';
import { judgeEnvironment, readJudgeConfig, validateJudgeEnvironment } from './judge.js';

const jwtSecret = z.string().trim().regex(/^[a-f0-9]{64}$/i)
  .transform((value) => value.toLowerCase())
  .refine((value) => new Set(value.match(/../g)).size >= 16, 'Use a randomly generated 32-byte secret');

function tokenLifetime(maxSeconds) {
  const units = { s: 1, m: 60, h: 3600, d: 86400 };
  return z.string().regex(/^[1-9]\d{0,6}[smhd]$/)
    .transform((value) => Number(value.slice(0, -1)) * units[value.at(-1)])
    .pipe(z.number().int().min(1).max(maxSeconds));
}

const environmentSchema = z.object({
  ...judgeEnvironment,
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().trim().default('').refine(
    (value) => value === '' || /^mongodb(?:\+srv)?:\/\/\S+$/.test(value),
    'Must be blank or a MongoDB connection URI',
  ),
  CORS_ORIGIN: z.url().default('http://localhost:5173').refine((value) => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && url.origin === value;
    } catch {
      return false;
    }
  }, 'Must be one HTTP(S) origin without a path or trailing slash'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  TRUSTED_PROXY_IPS: z.string().trim().default('')
    .transform((value) => value === '' ? [] : value.split(',').map((address) => address.trim()))
    .refine((addresses) => addresses.every((address) => isIP(address) !== 0
      && !['0.0.0.0', '::'].includes(address)), 'Use exact proxy IP addresses'),
  DNS_SERVERS: z.string().trim().default('')
    .transform((value) => value === '' ? [] : value.split(',').map((server) => server.trim()))
    .refine((servers) => servers.every((server) => isIP(server) !== 0), 'Must be a comma-separated list of IP addresses'),
  JWT_ACCESS_SECRET: jwtSecret,
  JWT_REFRESH_SECRET: jwtSecret,
  JWT_ACCESS_EXPIRES_IN: tokenLifetime(3600).prefault('15m'),
  JWT_REFRESH_EXPIRES_IN: tokenLifetime(30 * 86400).prefault('7d'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
}).superRefine((value, context) => {
  validateJudgeEnvironment(value, context);
  if (value.NODE_ENV === 'production' && !value.MONGODB_URI) {
    context.addIssue({
      code: 'custom',
      path: ['MONGODB_URI'],
      message: 'Required in production',
    });
  }
  if (value.NODE_ENV === 'production') {
    if (!value.CORS_ORIGIN.startsWith('https://')) {
      context.addIssue({ code: 'custom', path: ['CORS_ORIGIN'], message: 'HTTPS origin required in production' });
    }
    if (value.MONGODB_URI) {
      let secureConnection = false;
      try {
        // Parsing driver options also covers URI aliases and conflicting options without connecting.
        const options = new mongoose.mongo.MongoClient(value.MONGODB_URI).options;
        secureConnection = options.tls === true && options.rejectUnauthorized !== false
          && !options.checkServerIdentity && !options.tlsInsecure;
      } catch {
        // Do not expose driver parsing errors, which may include connection details.
      }
      if (!secureConnection) {
        context.addIssue({ code: 'custom', path: ['MONGODB_URI'], message: 'Validated TLS required in production' });
      }
    }
  }
  if (value.JWT_ACCESS_SECRET === value.JWT_REFRESH_SECRET) {
    context.addIssue({ code: 'custom', path: ['JWT_REFRESH_SECRET'], message: 'Use independent secrets' });
  }
  if (value.JWT_REFRESH_EXPIRES_IN <= value.JWT_ACCESS_EXPIRES_IN) {
    context.addIssue({ code: 'custom', path: ['JWT_REFRESH_EXPIRES_IN'], message: 'Must outlast access tokens' });
  }
});

export function readConfig(environment = process.env) {
  const result = environmentSchema.safeParse(environment);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    // Report field names only: the supplied values may contain credentials.
    throw new Error(`Invalid environment configuration. Check: ${fields.join(', ')}.`);
  }

  return {
    judge: readJudgeConfig(result.data),
    port: result.data.PORT,
    mongodbUri: result.data.MONGODB_URI,
    corsOrigin: result.data.CORS_ORIGIN,
    nodeEnv: result.data.NODE_ENV,
    trustedProxyIps: result.data.TRUSTED_PROXY_IPS,
    dnsServers: result.data.DNS_SERVERS,
    jwtAccessSecret: Buffer.from(result.data.JWT_ACCESS_SECRET, 'hex'),
    jwtRefreshSecret: Buffer.from(result.data.JWT_REFRESH_SECRET, 'hex'),
    jwtAccessSeconds: result.data.JWT_ACCESS_EXPIRES_IN,
    jwtRefreshSeconds: result.data.JWT_REFRESH_EXPIRES_IN,
    bcryptSaltRounds: result.data.BCRYPT_SALT_ROUNDS,
  };
}
