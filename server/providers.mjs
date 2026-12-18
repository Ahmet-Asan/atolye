import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { Codex } from './codex.mjs';

const execute = promisify(execFile);
const cli = {
  codex: () => process.env.ATOLYE_CODEX || 'codex',
  claude: () => process.env.ATOLYE_CLAUDE || 'claude',
  antigravity: () => process.env.ATOLYE_AGY || 'agy',
};
export const providers = {
  codex: { label: 'Codex', login: 'ChatGPT ile giriş', args: ['login'], hint: 'Codex CLI ve ChatGPT hesabı' },
  antigravity: { label: 'Antigravity', login: 'Google ile giriş', args: ['acp', '--login'], hint: 'Antigravity CLI (agy) ve Google hesabı' },
  claude: { label: 'Claude Code', login: 'Claude hesabıyla giriş', args: ['auth', 'login'], hint: 'Claude Code CLI ve Claude hesabı' },
};

export async function providerStatus() {
  return Object.fromEntries(await Promise.all(Object.entries(providers).map(async ([id, info]) => {
    const data = { label: info.label, login: info.login, hint: info.hint, installed: false, ready: false };
    try {
      await execute(cli[id](), ['--version'], { timeout: 5000 });
      data.installed = true;
      if (id === 'codex') {
        await execute(cli[id](), ['login', 'status'], { timeout: 5000 });
        data.ready = true;
      } else if (id === 'claude') {
        const { stdout } = await execute(cli[id](), ['auth', 'status', '--json'], { timeout: 5000 });
        data.ready = JSON.parse(stdout).loggedIn === true;
      } else {
        data.ready = null;
      }
    } catch {}
    return [id, data];
  })));
}

export async function login(id) {
  if (!Object.hasOwn(providers, id)) throw new Error('Bilinmeyen sağlayıcı.');
  await execute(cli[id](), ['--version'], { timeout: 5000 });
  const terminals = process.platform === 'win32' ? [
    ['wt.exe', [], ['new-tab']],
  ] : [
    ['xdg-terminal-exec', [], []],
    ['konsole', ['-e'], ['--hold']],
    ['gnome-terminal', ['--'], []],
    ['kitty', [], ['--hold']],
    ['alacritty', ['-e'], ['--hold']],
    ['xterm', ['-e'], ['-hold']],
  ];
  for (const [exe, separator, options] of terminals) {
    try {
      const terminal = spawn(exe, [...options, ...separator, cli[id](), ...providers[id].args], {
        detached: true, stdio: 'ignore',
      });
      await new Promise((resolve, reject) => {
        terminal.once('spawn', resolve);
        terminal.once('error', reject);
      });
      terminal.unref();
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  throw new Error(`Terminal bulunamadı. Terminalde ${cli[id]()} ${providers[id].args.join(' ')} çalıştırın.`);
}

export async function openProvider(id, cwd) {
  if (id === 'codex') {
    const client = new Codex(cwd);
    try { await client.initialize(); } catch (error) { client.close(); throw error; }
    return client;
  }
  if (!Object.hasOwn(providers, id)) throw new Error('Bilinmeyen sağlayıcı.');
  return {
    async agent({ cwd: directory, prompt, writable, model }) {
      const args = id === 'claude'
        ? ['--print', '--output-format', 'text', '--setting-sources', '', '--strict-mcp-config',
          '--no-session-persistence', '--permission-mode', writable ? 'acceptEdits' : 'plan',
          '--tools', writable ? 'Read,Glob,Grep,Edit,Write' : 'Read,Glob,Grep']
        : ['--no-server', '--sandbox', '--mode', writable ? 'accept-edits' : 'plan', '--disable-slash-commands', '--output-format', 'text', '-p', prompt];
      if (model) args.push('--model', model);
      const env = { ...process.env };
      if (id === 'claude') {
        delete env.CLAUDECODE;
        delete env.CLAUDE_CODE_OAUTH_TOKEN;
        delete env.ANTHROPIC_AUTH_TOKEN;
      } else {
        delete env.GEMINI_API_KEY;
        delete env.GOOGLE_API_KEY;
      }
      const answer = await new Promise((resolve, reject) => {
        let requiresLogin = false;
        const child = execFile(cli[id](), args, {
          cwd: directory, env, timeout: 10 * 60_000, maxBuffer: 2 * 1024 * 1024,
        }, (error, stdout, stderr) => {
          if (requiresLogin) reject(new Error('Antigravity oturumu gerekli. Sağlayıcı bağlantısından Google ile giriş yapın.'));
          else if (error) reject(new Error((stderr || stdout || error.code || 'CLI başarısız.').toString().trim().slice(0, 1200)));
          else resolve(stdout.trim());
        });
        if (id === 'antigravity') {
          let diagnostics = '';
          child.stderr.on('data', (chunk) => {
            diagnostics = (diagnostics + chunk).slice(-2048);
            if (/authentication required|not authenticated|login required/i.test(diagnostics)) {
              requiresLogin = true;
              child.kill();
            }
          });
        }
        child.stdin.on('error', () => {});
        child.stdin.end(id === 'claude' ? prompt : undefined);
      });
      if (!answer) throw new Error('Sağlayıcı boş bir sonuç döndürdü.');
      return answer;
    },
    close() {},
  };
}

export async function availableModels(id, cwd) {
  if (!Object.hasOwn(providers, id)) throw new Error('Bilinmeyen sağlayıcı.');
  if (id === 'claude') {
    return { source: 'aliases', models: ['sonnet', 'opus', 'haiku'].map((id) => ({ id, label: id })) };
  }
  if (id === 'antigravity') {
    const { stdout } = await execute(cli[id](), ['-p', '/model'], { cwd, timeout: 15_000 });
    const models = stdout.split(/\r?\n/).flatMap((line) => {
      const item = line.trim().match(/^(?:[•*\-]\s*)?([\w.-]+-[\w.-]+)\s*(?:\(([^)]+)\))?$/);
      return item ? [{ id: item[1], label: item[2] || item[1] }] : [];
    });
    return { source: 'provider', models };
  }
  const client = await openProvider('codex', cwd);
  try {
    const models = [];
    let cursor = null;
    do {
      const result = await client.request('model/list', { cursor, limit: 50, includeHidden: false });
      models.push(...result.data.map((entry) => ({ id: entry.model || entry.id, label: entry.displayName || entry.model || entry.id })));
      cursor = result.nextCursor;
    } while (cursor && models.length < 200);
    return { source: 'provider', models };
  } finally {
    client.close();
  }
}
