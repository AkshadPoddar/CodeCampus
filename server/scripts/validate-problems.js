import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { starterProblems } from './data/starter-problems.js';
import { validateStarterDataset } from './data/validate-starter.js';

const execute = promisify(execFile);

async function compileStarters() {
  const directory = await mkdtemp(join(tmpdir(), 'codecampus-java-'));
  try {
    const files = await Promise.all(starterProblems.map(async ({ content }, index) => {
      const packageName = `starter${index + 1}`;
      const sourceDirectory = join(directory, packageName);
      await mkdir(sourceDirectory);
      const file = join(sourceDirectory, 'Main.java');
      await writeFile(file, `package ${packageName};\n${content.starterCode.java}`);
      return file;
    }));
    await execute('javac', ['--release', '17', '-d', directory, ...files], { windowsHide: true });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

try {
  const options = process.argv.slice(2);
  if (options.length > 1 || (options.length && options[0] !== '--check-java')) {
    throw new Error('Usage: npm.cmd --prefix server run validate:problems -- [--check-java]');
  }
  const { problems, samples, hidden, crossChecks } = await validateStarterDataset();
  console.info(`Verified ${problems} problems, ${samples} sample outputs, ${hidden} hidden outputs and ${crossChecks} randomized reference comparisons.`);
  if (options.includes('--check-java')) {
    await compileStarters();
    console.info(`Compiled ${problems} Java starter files with javac --release 17.`);
  }
} catch (error) {
  console.error(error.code === 'ENOENT' ? 'Install a JDK with javac for --check-java.' : error.message);
  process.exitCode = 1;
}
