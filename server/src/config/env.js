import { z } from 'zod';
import { isIP } from 'node:net';

const environmentSchema = z.object({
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
  DNS_SERVERS: z.string().trim().default('')
    .transform((value) => value === '' ? [] : value.split(',').map((server) => server.trim()))
    .refine((servers) => servers.every((server) => isIP(server) !== 0), 'Must be a comma-separated list of IP addresses'),
}).superRefine((value, context) => {
  if (value.NODE_ENV === 'production' && !value.MONGODB_URI) {
    context.addIssue({
      code: 'custom',
      path: ['MONGODB_URI'],
      message: 'Required in production',
    });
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
    port: result.data.PORT,
    mongodbUri: result.data.MONGODB_URI,
    corsOrigin: result.data.CORS_ORIGIN,
    nodeEnv: result.data.NODE_ENV,
    dnsServers: result.data.DNS_SERVERS,
  };
}
