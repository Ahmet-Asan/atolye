import { resolve } from 'node:path';
import { createExample } from './example.mjs';

process.env.ATOLYE_PROJECT = await createExample(resolve('.atolye/examples'));
const { ready } = await import('../server/index.mjs');
try {
  await ready;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
