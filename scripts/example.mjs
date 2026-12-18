import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const template = fileURLToPath(new URL('../example', import.meta.url)).replace(/app\.asar(?=[/\\])/, 'app.asar.unpacked');

export async function createExample(directory) {
  await mkdir(directory, { recursive: true });
  const cwd = await mkdtemp(join(directory, 'sayac-'));
  await cp(template + sep, cwd, { recursive: true });
  await writeFile(join(cwd, '.gitignore'), '.dart_tool/\n.flutter-plugins-dependencies\nbuild/\npubspec.lock\n');
  await exec('git', ['init', '-q'], { cwd });
  await exec('git', ['add', '.'], { cwd });
  await exec('git', ['-c', 'core.hooksPath=' + (process.platform === 'win32' ? 'NUL' : '/dev/null'),
    '-c', 'user.name=Atölye', '-c', 'user.email=atolye@example.invalid', 'commit', '-qm', 'Örnek Flutter sayacı'], { cwd });
  return cwd;
}
