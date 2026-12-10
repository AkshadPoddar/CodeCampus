import { emitKeypressEvents } from 'node:readline';
import { createInterface } from 'node:readline/promises';
import dotenv from 'dotenv';
import { readConfig } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { configureDns } from '../src/config/dns.js';
import { createUser } from '../src/services/auth.service.js';
import { registerSchema } from '../src/validators/auth.validator.js';
import { ApiError } from '../src/utils/ApiError.js';

const { stdin, stdout } = process;

function readPassword(prompt) {
  return new Promise((resolve, reject) => {
    let password = '';
    const previousRawMode = stdin.isRaw;
    function finish() {
      stdin.off('keypress', onKeypress);
      stdin.setRawMode(previousRawMode);
      stdin.pause();
      stdout.write('\n');
    }
    function onKeypress(value, key) {
      if ((key.ctrl && key.name === 'c') || (key.ctrl && key.name === 'd')) {
        finish();
        reject(new Error('Provisioning cancelled.'));
      } else if (key.name === 'return' || key.name === 'enter') {
        finish();
        resolve(password);
      } else if (key.name === 'backspace') {
        password = Array.from(password).slice(0, -1).join('');
      } else if (value && (!key.ctrl || key.meta) && !/[\x00-\x1f\x7f]/.test(value)) {
        password += value;
      }
    }

    stdout.write(prompt);
    emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.on('keypress', onKeypress);
    stdin.resume();
  });
}

async function provision() {
  const [role, ...extraArguments] = process.argv.slice(2);
  if (!['admin', 'coordinator'].includes(role) || extraArguments.length) {
    console.error('Usage: npm.cmd --prefix server run provision-user -- admin|coordinator');
    return 1;
  }
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error('Use an interactive terminal for the hidden password prompts.');
    return 1;
  }

  dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true });
  const config = readConfig();
  if (!config.mongodbUri) {
    console.error('Set MONGODB_URI in server/.env before provisioning.');
    return 1;
  }

  const input = createInterface({ input: stdin, output: stdout });
  let identity;
  try {
    const fullName = await input.question('Full name: ');
    const email = await input.question('Email address: ');
    identity = { fullName, email };
  } finally {
    input.close();
  }

  const password = await readPassword('Password (hidden): ');
  const parsed = registerSchema.safeParse({ ...identity, password });
  if (!parsed.success) {
    console.error(`Invalid account fields: ${[...new Set(parsed.error.issues.map((issue) => issue.path[0]))].join(', ')}.`);
    return 1;
  }
  if (password !== await readPassword('Confirm password (hidden): ')) {
    console.error('Passwords do not match.');
    return 1;
  }

  configureDns(config);
  try {
    if (!await connectDatabase(config.mongodbUri, console, { nodeEnv: config.nodeEnv })) return 1;
    await createUser(parsed.data, role, config.bcryptSaltRounds);
    console.info(`Created a new ${role} account.`);
    return 0;
  } catch (error) {
    console.error(error instanceof ApiError && error.statusCode === 409
      ? 'An account with this email already exists.' : 'Could not provision the account. Check database availability and permissions.');
    return 1;
  } finally {
    await disconnectDatabase();
  }
}

try {
  process.exitCode = await provision();
} catch (error) {
  const safeMessage = error.message === 'Provisioning cancelled.' || error.message.startsWith('Invalid environment configuration.');
  console.error(safeMessage ? error.message : 'Provisioning stopped before completion.');
  process.exitCode = 1;
}
