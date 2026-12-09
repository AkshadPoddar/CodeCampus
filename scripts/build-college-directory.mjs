import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const [sourceDirectory] = process.argv.slice(2);
if (!sourceDirectory) throw new Error('Provide the directory containing the AISHE JSON source files.');

const sources = ['colleges.json', 'universities.json', 'standalones.json'];
const sourceFiles = await Promise.all(sources.map((file) => readFile(resolve(sourceDirectory, file), 'utf8')));
const records = new Map();

for (const source of sourceFiles) {
  for (const { aisheCode, name, districtName, stateName } of JSON.parse(source)) {
    const collegeName = name?.trim().replace(/\s+/g, ' ');
    if (!aisheCode || !collegeName || collegeName.length > 250) {
      throw new Error('Found an invalid institution code or a name outside the registration field limit.');
    }
    records.set(aisheCode, [aisheCode, collegeName, districtName?.trim() ?? '', stateName?.trim() ?? '']);
  }
}

const directory = [...records.values()].sort((left, right) =>
  left[1].localeCompare(right[1], 'en-IN') || left[0].localeCompare(right[0], 'en-IN'));
const destination = new URL('../client/src/data/', import.meta.url);
await mkdir(destination, { recursive: true });
// An opaque extension lets the browser decode the payload consistently across static hosts.
await writeFile(new URL('indian-colleges.bin', destination), gzipSync(JSON.stringify(directory)));
console.log(`Built a directory with ${directory.length.toLocaleString('en-IN')} institutions.`);
