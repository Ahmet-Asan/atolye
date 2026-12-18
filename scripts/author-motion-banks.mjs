import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defaultOffice } from '../server/default-office.mjs';
import { createMotionBank } from '../src/rig-motion.mjs';

const makeLibrary = (designs) => Object.fromEntries(designs.map(({ id, motion }) => [id, createMotionBank(motion)]));
await writeFile(new URL('../public/motions.json', import.meta.url), JSON.stringify(makeLibrary(defaultOffice.designs)) + '\n');
const privateProfile = process.argv[2];
if (privateProfile) {
  const target = resolve(privateProfile);
  const profile = JSON.parse(await readFile(join(target, 'profile.json'), 'utf8'));
  await writeFile(join(target, 'assets', 'motions.json'), JSON.stringify(makeLibrary(profile.office.designs)) + '\n');
}
