import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const examples = resolve(process.cwd(), '.atolye/examples');
mkdirSync(examples, { recursive: true });
const cwd = mkdtempSync(resolve(examples, 'sayac-'));
cpSync(resolve(app, 'example'), cwd, { recursive: true });
const git = (...args) => execFileSync('git', args, { cwd, stdio: 'inherit' });
git('init', '-q');
git('add', '.');
git('-c', 'user.name=Atölye', '-c', 'user.email=atolye@example.invalid', 'commit', '-qm', 'Örnek Flutter sayacı');
const env = { ...process.env, ATOLYE_PROJECT: cwd };
execFileSync(process.execPath, [resolve(app, 'server/index.mjs')], { stdio: 'inherit', env });
