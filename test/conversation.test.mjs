import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { Conversations } from '../server/conversation.mjs';
import { git } from '../server/workshop.mjs';

test('Yönetici planlar, yazma onayından sonra alt ajan raporu ve izole diff kaydedilir', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'atolye-conversation-'));
  try {
    const project = join(temp, 'project');
    mkdirSync(project);
    await git(project, ['init', '-q']);
    writeFileSync(join(project, 'README.md'), 'Örnek\n');
    await git(project, ['add', 'README.md']);
    await git(project, ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Initial']);
    const calls = [];
    const config = {
      roster: () => null, appearances: () => ({}), onHire() {},
      async open(provider) {
        assert.equal(provider, 'codex');
        return {
          async agent(args) {
            calls.push(args);
            assert.equal(args.model, 'qa-model');
            if (args.schema) return JSON.stringify({ reply: 'Plan hazır', plan: ['Not ekle'],
              tasks: [{ name: 'Geliştirici', task: 'NOT.md ekle', staffId: '', area: 'dev', write: true }] });
            if (args.writable) {
              writeFileSync(join(args.cwd, 'NOT.md'), 'Tamamlandı\n');
              return 'NOT.md eklendi.';
            }
            return 'Geliştirici raporu alındı.';
          },
          close() {},
        };
      },
    };
    const chat = new Conversations(temp, config);
    const settle = async () => {
      for (let i = 0; chat.busy && i < 200; i++) await delay(10);
      assert.equal(chat.busy, false);
    };
    await chat.send({ cwd: project, content: 'Dosya ekle', provider: 'codex', model: 'qa-model' });
    await settle();
    assert.equal(chat.session.phase, 'approval');
    assert.equal(calls.length, 1);
    assert.equal(existsSync(join(chat.session.worktree, 'NOT.md')), false);
    chat.approve(true);
    await settle();
    assert.equal(chat.session.agents[0].status, 'done');
    assert.ok(chat.session.agents[0].reportId);
    assert.equal(chat.session.messages.at(-1).content, 'Geliştirici raporu alındı.');
    assert.match(chat.session.diff, /Tamamlandı/);
    assert.equal(readFileSync(join(chat.session.worktree, 'NOT.md'), 'utf8'), 'Tamamlandı\n');
    assert.equal(existsSync(join(project, 'NOT.md')), false);
    assert.equal(new Conversations(temp, config).session.messages.at(-1).content, 'Geliştirici raporu alındı.');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
