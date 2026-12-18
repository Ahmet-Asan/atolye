import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const TURN_TIMEOUT = 10 * 60_000;
const REQUEST_TIMEOUT = 45_000;

export class Codex {
  #seq = 0;
  #pending = new Map();
  #turns = new Map();
  #failure;

  constructor(cwd) {
    this.child = spawn(process.env.ATOLYE_CODEX || 'codex', ['app-server', '--stdio'], {
      cwd, stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.child.stderr.resume();
    this.child.stdin.on('error', (error) => this.#fail(error));
    this.child.on('error', (error) => this.#fail(error));
    this.child.on('close', (code) => this.#fail(new Error(`Codex süreci kapandı (${code ?? 'sinyal'}).`)));
    createInterface({ input: this.child.stdout }).on('line', (line) => this.#receive(line));
  }

  #fail(error) {
    this.#failure = error;
    for (const request of this.#pending.values()) request.reject(error);
    for (const turn of this.#turns.values()) turn.reject(error);
    this.#pending.clear();
    this.#turns.clear();
  }

  #send(message) {
    this.child.stdin.write(JSON.stringify(message) + '\n');
  }

  request(method, params = {}) {
    if (this.#failure) return Promise.reject(this.#failure);
    const id = ++this.#seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new Error(`Codex yanıt süresi doldu (${method}).`));
      }, REQUEST_TIMEOUT);
      this.#pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
      this.#send({ id, method, params });
    });
  }

  #receive(line) {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    if (message.id != null) {
      if (message.method) {
        this.#send({ id: message.id, error: { code: -32601, message: 'Bu etkileşim Atölye’de desteklenmiyor.' } });
        return;
      }
      const pending = this.#pending.get(message.id);
      if (!pending) return;
      this.#pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
      return;
    }
    const event = message.params;
    const turn = this.#turns.get(event?.threadId);
    if (!turn) return;
    if (message.method === 'item/completed' && event.item?.type === 'agentMessage') {
      turn.lastMessage = event.item.text;
      if (event.item.phase === 'final_answer') turn.finalMessage = event.item.text;
    }
    if (message.method === 'item/started') turn.onItem(event.item);
    if (message.method !== 'turn/completed') return;
    if (event.turn.status === 'completed') {
      const answer = turn.finalMessage || turn.lastMessage;
      if (answer?.trim()) turn.resolve(answer.trim());
      else turn.reject(new Error('Codex boş bir sonuç döndürdü.'));
    } else {
      turn.reject(new Error(event.turn.error?.message || `Codex oturumu ${event.turn.status} durumunda sonlandı.`));
    }
  }

  async initialize() {
    await this.request('initialize', { clientInfo: { name: 'atolye', title: 'Atölye', version: '0.1.0' } });
    this.#send({ method: 'initialized' });
  }

  async agent({ cwd, prompt, writable, schema, model, onItem = () => {} }) {
    const { thread } = await this.request('thread/start', {
      cwd, ephemeral: true, approvalPolicy: 'never', sandbox: writable ? 'workspace-write' : 'read-only',
      serviceName: 'atolye', ...(model && { model }),
    });
    let timer;
    const { promise, resolve, reject } = Promise.withResolvers();
    this.#turns.set(thread.id, { resolve, reject, onItem });
    timer = setTimeout(() => reject(new Error('Codex görevi zaman aşımına uğradı.')), TURN_TIMEOUT);
    const sandboxPolicy = writable
      ? { type: 'workspaceWrite', writableRoots: [cwd], networkAccess: false, excludeTmpdirEnvVar: true, excludeSlashTmp: true }
      : { type: 'readOnly', networkAccess: false };
    try {
      const started = this.request('turn/start', {
        threadId: thread.id, cwd, sandboxPolicy, outputSchema: schema, input: [{ type: 'text', text: prompt }],
      });
      const [, answer] = await Promise.all([started, promise]);
      return answer;
    } finally {
      clearTimeout(timer);
      this.#turns.delete(thread.id);
    }
  }

  close() {
    this.child.stdin.end();
    this.child.kill();
  }
}
