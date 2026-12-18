import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { flutter, git } from './workshop.mjs';
import { openProvider, providers } from './providers.mjs';

const inProgress = new Set(['planning', 'delegating', 'summarizing']);
const trim = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const workItem = {
  type: 'object', additionalProperties: false,
  properties: {
    name: { type: 'string' }, area: { type: 'string' }, staffId: { type: 'string' },
    task: { type: 'string' }, write: { type: 'boolean' },
  },
  required: ['name', 'area', 'staffId', 'task', 'write'],
};
const coordinatorSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    reply: { type: 'string' }, plan: { type: 'array', items: { type: 'string' } },
    tasks: { type: 'array', items: workItem },
  },
  required: ['reply', 'plan', 'tasks'],
};

export class Conversations {
  constructor(directory, { roster, appearances, onHire, open = openProvider }) {
    this.directory = directory;
    this.file = join(directory, 'conversations.json');
    this.roster = roster;
    this.appearances = appearances;
    this.onHire = onHire;
    this.open = open;
    const saved = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : {};
    this.items = saved.items || [];
    this.current = saved.current || null;
    for (const item of this.items) {
      if (inProgress.has(item.phase)) {
        item.phase = 'idle';
        this.message(item, 'system', 'Atölye kapandığı için görev kesildi. Çalışma kopyası saklandı.');
        for (const agent of item.agents) if (agent.status === 'working' || agent.status === 'queued') agent.status = 'failed';
      }
    }
    if (this.items.length) this.save();
  }

  get session() { return this.items.find(({ id }) => id === this.current); }
  get busy() { return inProgress.has(this.session?.phase); }
  snapshot() {
    return { session: this.session, items: this.items.map(({ id, projectName, provider, model }) => ({ id, projectName, provider, model })) };
  }
  save() {
    writeFileSync(this.file + '.tmp', JSON.stringify({ current: this.current, items: this.items }), { mode: 0o600 });
    renameSync(this.file + '.tmp', this.file);
  }
  message(session, role, content) {
    if (!content) return;
    session.messages.push({ id: randomUUID(), role, content, time: new Date().toISOString() });
  }
  record(session, agent, message) {
    session.events.push({ agent, message, time: new Date().toISOString() });
    session.events = session.events.slice(-120);
    this.save();
  }
  select(id) {
    if (this.busy || this.opening) throw new Error('Devam eden sohbet turunu bekleyin.');
    if (id !== null && !this.items.some((item) => item.id === id)) throw new Error('Sohbet bulunamadı.');
    this.current = id;
    this.save();
  }

  async send({ cwd, provider, model, content }) {
    if (this.busy || this.opening) throw new Error('Yönetici bu tur üzerinde çalışıyor.');
    if (this.session?.phase === 'approval') throw new Error('Önce bekleyen planı onaylayın veya iptal edin.');
    const message = trim(content, 8_000);
    if (!message) throw new Error('Yöneticiye bir mesaj yazın.');
    if (model != null && (typeof model !== 'string' || (model !== '' && !/^[\w.:-]{1,120}$/.test(model)))) {
      throw new Error('Model kimliği geçersiz.');
    }
    let session = this.session;
    if (!session) {
      if (!Object.hasOwn(providers, provider) || typeof cwd !== 'string' || !isAbsolute(cwd)) {
        throw new Error('Bir Git deposu ve sağlayıcı seçin.');
      }
      this.opening = true;
      try {
        const project = realpathSync((await git(realpathSync(cwd), ['rev-parse', '--show-toplevel'])).trim());
        const base = (await git(project, ['rev-parse', 'HEAD'])).trim();
        const id = randomUUID();
        const parent = join(this.directory, 'conversation-worktrees');
        mkdirSync(parent, { recursive: true, mode: 0o700 });
        const worktree = join(parent, id);
        await git(project, ['worktree', 'add', '--quiet', '--detach', worktree, base]);
        session = { id, project, projectName: basename(project), base, worktree, provider, model: model || '', phase: 'idle',
          messages: [], agents: [], events: [], reports: [] };
        this.items.unshift(session);
        this.current = id;
      } finally {
        this.opening = false;
      }
    }
    if (model != null) session.model = model;
    this.message(session, 'user', message);
    session.phase = 'planning';
    session.plan = [];
    session.agents = [];
    this.record(session, 'manager', 'Mesajı ve depo durumunu inceliyor.');
    void this.decide(session).catch((error) => this.fail(session, error));
  }
  fail(session, error) {
    session.phase = 'idle';
    for (const agent of session.agents) if (agent.status === 'working' || agent.status === 'queued') agent.status = 'failed';
    this.message(session, 'system', trim(error.message, 1600) || 'İşlem kesildi.');
    this.record(session, 'system', 'Sohbet turu kesildi.');
  }

  async ask(session, prompt, options = {}) {
    const client = await this.open(session.provider, session.worktree);
    try {
      return await client.agent({ cwd: session.worktree, model: session.model, prompt, ...options });
    } finally {
      client.close();
      if ((await git(session.worktree, ['rev-parse', 'HEAD'])).trim() !== session.base) {
        throw new Error('Ajan çalışma kopyasının sabit Git sürümünü değiştirdi.');
      }
    }
  }
  transcript(session) {
    return JSON.stringify(session.messages.slice(-24).map(({ role, content }) => ({ role, content: trim(content, 3000) })));
  }
  async decide(session) {
    const roster = this.roster();
    const capacity = Math.min(6, roster ? roster.assignable.length + roster.emptyDesks.length : 6);
    const answer = await this.ask(session, [
      'Bu repoda kullanıcıyla Türkçe konuşan Yönetici sensin. Repo dosyalarını salt okunur inceleyebilirsin. Kod yazma.',
      'Sorulara doğrudan yanıt ver. İş gerekiyorsa planla, her bağımsız işe bir alt ajan ata.',
      'Atölye tasks dizisindeki görevleri gerçek alt ajanlara verir ve raporları sana getirir. Görev açmak için ayrıca onay isteme veya alt ajan açamadığını söyleme. Bu adımda yalnız JSON ile delege et.',
      'Yazma yapacak görevler için write true. Salt okunur araştırma ve raporlama için false. Yazacak işleri sırayla çalıştıracağız.',
      'Testi gerekli bulursan bunu bir alt ajanın görevinde açıkça belirt. Commit ve push istenmez.',
      'Mevcut uygun çalışan varsa staffId ile önce onu seç. Her staffId en fazla bir kez. Yeni işe alım için staffId boş.',
      ...((roster?.assignable || []).map(({ id, focus, area }) => `${id} | ${focus} | ${area || ''}`)),
      `En çok ${capacity} görev. Basit sohbet için tasks ve plan boş kalabilir.`,
      'Yalnız JSON: {"reply":"Türkçe yanıt","plan":["adım"],"tasks":[{"name":"rol","task":"iş","area":"","staffId":"","write":false}]}',
      'Sohbet geçmişi ve son kullanıcı isteği:', this.transcript(session),
    ].join('\n'), { schema: coordinatorSchema });
    const parsed = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1));
    const requests = (Array.isArray(parsed.tasks) ? parsed.tasks : []).flatMap((entry) => {
      const task = trim(entry?.task, 2400);
      const name = trim(entry?.name, 55);
      return task && name ? [{ task, name, area: trim(entry.area, 60), staffId: trim(entry.staffId, 80), write: entry.write === true }] : [];
    }).slice(0, capacity);
    session.plan = (Array.isArray(parsed.plan) ? parsed.plan : []).map((line) => trim(line, 800)).filter(Boolean).slice(0, 12);
    this.message(session, 'manager', trim(parsed.reply, 10_000));
    const needsApproval = requests.some(({ write }) => write);
    session.requests = requests;
    if (needsApproval) {
      session.phase = 'approval';
      this.record(session, 'manager', 'Değişiklik planı hazır. Onay bekliyor.');
    } else if (requests.length) {
      session.phase = 'delegating';
      await this.delegate(session);
    } else {
      session.phase = 'idle';
      this.save();
    }
  }

  approve(approved) {
    const session = this.session;
    if (session?.phase !== 'approval') throw new Error('Onay bekleyen plan yok.');
    if (!approved) {
      session.phase = 'idle';
      session.requests = [];
      this.message(session, 'system', 'Kullanıcı bu planı iptal etti.');
      this.save();
      return;
    }
    session.phase = 'delegating';
    this.record(session, 'manager', 'Onay alındı. Alt ajanlar görevlendiriliyor.');
    void this.delegate(session).catch((error) => this.fail(session, error));
  }

  async delegate(session) {
    const roster = this.roster();
    const requests = session.requests;
    const { assignments, added } = roster
      ? roster.assign(requests, this.appearances())
      : { assignments: requests.map((entry, i) => ({ ...entry, id: 'worker-' + (i + 1), color: '#e8bf78', status: 'queued' })), added: [] };
    for (const agent of added) this.onHire(agent, session);
    session.agents = assignments;
    session.requests = [];
    const reports = [];
    if (assignments.length < requests.length) {
      reports.push('Bazı işler için uygun çalışan veya boş masa bulunamadı.');
    }
    for (const agent of assignments) {
      agent.status = 'working';
      this.record(session, agent.id, agent.task);
      try {
        const prior = reports.slice(-5).join('\n').slice(-10_000);
        agent.report = trim(await this.ask(session, [
          `Sen alt ajansın. Görevin: ${agent.task}`,
          agent.write ? 'Onaylı görevi bu çalışma kopyasında uygula.' : 'Salt okunur incele ve raporla.',
          'Git commit, push veya ağ işlemi yapma. Sonuçta değişen dosyaları ve gerçekten çalıştırdığın testleri bildir.',
          'Son kullanıcı isteği:', this.transcript(session),
          'Önceki alt ajan raporları:', prior,
        ].join('\n'), { writable: agent.write === true }), 12_000);
        agent.status = 'done';
        agent.reportId = randomUUID();
        this.record(session, agent.id, 'Gerçek görev raporu Yöneticiye teslim edildi.');
      } catch (error) {
        agent.status = 'failed';
        agent.report = trim(error.message, 1500);
        this.record(session, agent.id, 'Görev tamamlanamadı.');
      }
      reports.push(`${agent.name} (${agent.status}): ${agent.report}`);
    }
    session.phase = 'summarizing';
    this.record(session, 'manager', 'Raporları değerlendiriyor.');
    session.reports.push(...reports);
    session.reports = session.reports.slice(-25);
    if (assignments.some((agent) => agent.write)) {
      await git(session.worktree, ['add', '--intent-to-add', '--all', '--', '.']);
      session.diff = (await git(session.worktree, ['diff', '--no-ext-diff', '--no-textconv', session.base, '--'])).slice(0, 120_000);
      if (existsSync(join(session.worktree, 'pubspec.yaml'))) session.test = await flutter(session.worktree);
    }
    this.save();
    const summary = await this.ask(session, [
      'Sen Yönetici ajansın. Dosya değiştirme. Raporları kullanıcıya Türkçe ve somut biçimde aktar.',
      'Yapılmamış testleri başarılı gösterme. Yazma gerektiğinde yeni bir kullanıcı turu bekle.',
      this.transcript(session), reports.join('\n').slice(0, 45_000),
      session.test ? JSON.stringify(session.test).slice(-10_000) : '',
    ].join('\n'));
    this.message(session, 'manager', trim(summary, 16_000));
    session.phase = 'idle';
    this.record(session, 'manager', 'Sonuç sohbete yazıldı.');
  }
}
