import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { openProvider } from './providers.mjs';

const exec = promisify(execFile);
const options = { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 };
export const git = async (cwd, args) => (await exec('git', [
  '-c', 'core.hooksPath=' + (process.platform === 'win32' ? 'NUL' : '/dev/null'), '-c', 'core.fsmonitor=false', ...args,
], { cwd, ...options })).stdout;
const clip = (value, limit) => String(value || '').slice(0, limit).trim();
export const active = new Set(['planning', 'specialists', 'implementing', 'testing', 'reviewing']);
export const baseline = [
  { id: 'manager', name: 'Yönetici', room: 'Yönetim', color: '#eab180' },
  { id: 'developer', name: 'Geliştirici', room: 'Geliştirme', color: '#a3ebbb' },
  { id: 'reviewer', name: 'İnceleyici', room: 'Test ve kalite', color: '#a6c7e7' },
];
const managerSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    plan: { type: 'array', items: { type: 'string' } },
    specialists: {
      type: 'array', items: {
        type: 'object', additionalProperties: false,
        properties: { name: { type: 'string' }, task: { type: 'string' }, staffId: { type: 'string' }, area: { type: 'string' } },
        required: ['name', 'task', 'staffId', 'area'],
      },
    },
  },
  required: ['plan', 'specialists'],
};

function parsePlan(answer, maxSpecialists) {
  const fenced = answer.match(/```(?:json)?\s*([\s\S]+?)```/i);
  const from = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  const json = JSON.parse(fenced?.[1] || answer.slice(from, end + 1));
  const plan = Array.isArray(json.plan) ? json.plan.filter((line) => typeof line === 'string').map((line) => clip(line, 1000)).filter(Boolean) : [];
  if (!plan.length) throw new Error('Yönetici uygulanabilir bir plan döndürmedi.');
  const specialists = Array.isArray(json.specialists) ? json.specialists.flatMap((specialist) => {
    if (typeof specialist?.name !== 'string' || typeof specialist.task !== 'string') return [];
    const name = clip(specialist.name, 55);
    const task = clip(specialist.task, 1000);
    return name && task ? [{ id: randomUUID(), name, task, staffId: clip(specialist.staffId, 80), area: clip(specialist.area, 60), room: 'Planlama', color: '#e8bf78', status: 'queued' }] : [];
  }).slice(0, maxSpecialists) : [];
  return { plan: plan.slice(0, 12), specialists };
}

export async function flutter(cwd) {
  const command = process.env.ATOLYE_FLUTTER || 'flutter';
  const windows = process.platform === 'win32';
  if (windows && !/^[a-z0-9_.:\\ /-]+$/i.test(command)) throw new Error('Flutter komutunun Windows yolu geçersiz.');
  const steps = [];
  for (const args of [['pub', 'get', '--offline'], ['test', '--no-pub', '--reporter', 'expanded']]) {
    const started = Date.now();
    const step = { command: ['flutter', ...args].join(' '), exitCode: 0, output: '' };
    try {
      const exe = windows ? (process.env.ComSpec || 'cmd.exe') : command;
      const argv = windows ? ['/d', '/s', '/c', `""${command}" ${args.join(' ')}"`] : args;
      const output = await exec(exe, argv, { cwd, ...options, windowsVerbatimArguments: windows, env: { ...process.env, CI: 'true', FLUTTER_SUPPRESS_ANALYTICS: 'true' } });
      step.output = clip(output.stdout + output.stderr, 75_000);
    } catch (error) {
      step.exitCode = typeof error.code === 'number' ? error.code : null;
      step.output = clip([error.stdout, error.stderr].filter(Boolean).join('\n') || error.code || 'Komut tamamlanamadı.', 75_000);
    }
    steps.push({ ...step, milliseconds: Date.now() - started });
    if (step.exitCode !== 0) break;
  }
  return { passed: steps.length === 2 && steps.every((step) => step.exitCode === 0), steps };
}

export class Workshop {
  constructor(data, onAgentCreated = () => {}, getRoster = () => null, getAppearances = () => ({})) {
    this.getRoster = getRoster;
    this.getAppearances = getAppearances;
    this.onAgentCreated = onAgentCreated;
    this.data = resolve(data);
    mkdirSync(this.data, { recursive: true, mode: 0o700 });
    this.file = join(this.data, 'latest.json');
    if (existsSync(this.file)) {
      this.run = JSON.parse(readFileSync(this.file, 'utf8'));
      if (active.has(this.run.phase)) {
        this.run.phase = 'failed';
        this.run.error = 'Atölye kapandığı için görev kesildi.';
        this.save();
      }
    }
  }

  save() {
    const file = this.file + '.tmp';
    writeFileSync(file, JSON.stringify(this.run, null, 2), { mode: 0o600 });
    renameSync(file, this.file);
  }

  event(agent, message) {
    this.run.events.push({ time: new Date().toISOString(), agent, message: clip(message, 300) });
    this.run.events = this.run.events.slice(-160);
    this.save();
  }

  set(phase, agent, message) {
    this.run.phase = phase;
    this.event(agent, message);
  }

  fail(error) {
    this.run.error = clip(error.message, 2000) || 'İşlem başarısız oldu.';
    this.set('failed', 'system', this.run.error);
  }

  async start({ cwd, task, provider }) {
    if (this.run && active.has(this.run.phase)) throw new Error('Bir görev zaten çalışıyor.');
    if (this.run?.phase === 'approval') throw new Error('Mevcut planı onaylayın veya iptal edin.');
    if (typeof cwd !== 'string' || !isAbsolute(cwd)) throw new Error('Flutter reposunun tam yolunu girin.');
    if (typeof task !== 'string' || !task.trim() || task.length > 8_000) throw new Error('1–8000 karakterlik bir görev girin.');
    if (!['codex', 'antigravity', 'claude'].includes(provider)) throw new Error('Bir sağlayıcı seçin.');

    const run = { id: randomUUID(), phase: 'planning', task: task.trim(), provider, project: cwd, events: [], agents: [] };
    this.run = run;
    this.event('manager', 'Görev alındı. Flutter reposu kontrol ediliyor.');
    void this.plan(cwd).catch((error) => this.fail(error));
    return run;
  }

  async agent(client, id, prompt, writable = false, schema) {
    const cwd = this.run.worktree;
    try {
      return await client.agent({
        cwd, prompt, writable, schema,
        onItem: (item) => {
          if (item.type === 'fileChange') this.event(id, 'Dosya değişikliği işleniyor.');
          if (item.type === 'commandExecution') this.event(id, 'Proje dosyaları inceleniyor.');
        },
      });
    } finally {
      const head = (await git(cwd, ['rev-parse', 'HEAD'])).trim();
      if (head !== this.run.base) throw new Error('Ajan sabitlenmiş Git sürümünü değiştirdi.');
    }
  }

  async plan(cwd) {
    const project = realpathSync((await git(realpathSync(cwd), ['rev-parse', '--show-toplevel'])).trim());
    if (!existsSync(join(project, 'pubspec.yaml'))) throw new Error('Git kökünde pubspec.yaml bulunamadı.');
    const base = (await git(project, ['rev-parse', 'HEAD'])).trim();
    const runs = join(this.data, 'worktrees');
    mkdirSync(runs, { recursive: true, mode: 0o700 });
    const worktree = join(runs, this.run.id);
    await git(project, ['worktree', 'add', '--quiet', '--detach', worktree, base]);
    Object.assign(this.run, { project, base, worktree, projectName: basename(project) });
    this.event('manager', 'Plan, sabitlenmiş Git sürümü üzerinde hazırlanıyor.');
    const client = await openProvider(this.run.provider, worktree);
    try {
      const roster = this.getRoster();
      const maxSpecialists = roster ? roster.emptyDesks.length + roster.assignable.length : 3;
      const instructions = roster
        ? [
          'Yalnız işe yarayacak uzmanlara görev ver. Mevcut uzman uygunsa önce onu kullan.',
          'Mevcut uzman için staffId alanına kimliğini, area alanına uzmanlık alanını yaz. Yeni uzman ancak ilgili alanı karşılayan müsait uzman yoksa oluşturulur; staffId boş olsun ve area özgül uzmanlık alanını göstersin. Onay isteme.',
          `Boş masa: ${roster.emptyDesks.length}. En çok ${maxSpecialists} uzman ata. Boş masa yoksa yalnız mevcut uzmanlara görev ver.`,
          'Mevcut uzmanlar:',
          ...roster.assignable.map((person) => `${person.id} (alan: ${person.area || 'özel'}) — ${person.focus}`),
        ]
        : ['Gerçekten gerekiyorsa en çok üç geçici uzman oluştur. staffId boş olsun.'];
      const prompt = [
        'Rolün Atölye yöneticisi. Yerel Flutter projesini yalnızca oku ve Türkçe bir plan hazırla. Kod yazma.',
        'Uzman görevi bu plan kapsamında salt okunur teknik incelemedir. Uzman gerekmiyorsa specialists boş kalabilir.',
        ...instructions,
        'Yalnız geçerli JSON döndür: {"plan":["adım"],"specialists":[{"name":"Uzman rolü","task":"inceleyeceği iş","staffId":"","area":""}]}.',
        'Kullanıcının görevi:', this.run.task,
      ].join('\n');
      const answer = await this.agent(client, 'manager', prompt, false, managerSchema);
      const pending = await git(worktree, ['status', '--porcelain']);
      if (pending.trim()) throw new Error('Planlama sırasında çalışma kopyasında beklenmeyen değişiklik oldu.');
      const { plan, specialists } = parsePlan(answer, maxSpecialists);
      this.run.plan = plan;
      const { assignments, added } = roster
        ? roster.assign(specialists, this.getAppearances())
        : { assignments: specialists, added: specialists };
      const newIds = new Set(added.map(({ id }) => id));
      this.run.agents = assignments;
      for (const agent of assignments) {
        if (newIds.has(agent.id)) {
          this.event('manager', agent.desk
            ? `${agent.name} oluşturuldu, ${agent.desk}. masaya oturdu ve görevi atandı.`
            : `${agent.name} oluşturuldu ve görevi atandı.`);
          this.onAgentCreated(agent, this.run);
        } else {
          this.event('manager', `${agent.name} göreve atandı.`);
        }
      }
      if (specialists.length > assignments.length) this.event('manager', 'Bazı uzman istekleri mevcut ekip ve masa kapasitesine uymadı.');
      this.set('approval', 'manager', 'Plan hazır. Kod değişikliği için onay bekleniyor.');
    } finally {
      client.close();
    }
  }

  approve(id) {
    if (this.run?.id !== id || this.run?.phase !== 'approval') throw new Error('Onaylanabilir plan bulunamadı.');
    this.set('specialists', 'system', 'Plan onaylandı.');
    void this.apply().catch((error) => this.fail(error));
  }

  cancel(id) {
    if (this.run?.id !== id || this.run?.phase !== 'approval') throw new Error('İptal edilebilir bir plan yok.');
    this.set('cancelled', 'system', 'Plan iptal edildi.');
  }

  async diff() {
    const { base, worktree } = this.run;
    await git(worktree, ['add', '--intent-to-add', '--all', '--', '.']);
    const flags = ['diff', '--no-ext-diff', '--no-textconv', '--no-color'];
    const diff = await git(worktree, [...flags, '--binary', base, '--']);
    const stat = await git(worktree, [...flags, '--stat', base, '--']);
    this.run.diff = clip(diff, 120_000);
    this.run.stat = stat.trim();
    if (diff.length > 120_000) this.run.diff += '\n… Tam diff için çalışma kopyasını açın.';
    this.save();
  }

  async apply() {
    const run = this.run;
    const client = await openProvider(run.provider, run.worktree);
    try {
      const specialists = [];
      for (const agent of run.agents) {
        agent.status = 'working';
        this.event(agent.id, agent.task);
        try {
          const answer = await this.agent(client, agent.id, `Atölye'de ${agent.name} rolündesin. Yalnızca oku. ${agent.task}\nGörev: ${run.task}\nÖnerini Türkçe raporla.`);
          agent.report = clip(answer, 4500);
          agent.status = 'done';
          specialists.push(`${agent.name}\n${agent.report}`);
          this.event(agent.id, 'Uzman görüşü geliştiriciye iletildi.');
        } catch (error) {
          agent.status = 'failed';
          agent.report = clip(error.message, 1000);
          this.event(agent.id, 'Uzman görüşü alınamadı.');
        }
      }
      const pending = await git(run.worktree, ['status', '--porcelain']);
      if (pending.trim()) throw new Error('Uzman incelemesi sırasında çalışma kopyasında beklenmeyen değişiklik oldu.');
      this.set('implementing', 'developer', 'Onaylı plan izole çalışma kopyasında uygulanıyor.');
      try {
        run.implementation = clip(await this.agent(client, 'developer', [
          'Rolün Flutter geliştiricisi. Yalnız bu çalışma kopyasında onaylı planı uygula.',
          'Git commit veya push yapma. Flutter testini Atölye çalıştıracak. Yeni bağımlılık ekleme.',
          `Görev: ${run.task}`, 'Onaylı plan:', ...run.plan, 'Uzman görüşleri:', ...specialists,
          'Türkçe kısa uygulama özeti yaz.',
        ].join('\n'), true), 16_000);
      } finally {
        await this.diff();
      }
      this.set('testing', 'system', 'Flutter bağımlılıkları ve testler çalıştırılıyor.');
      run.test = await flutter(run.worktree);
      this.set('reviewing', 'reviewer', run.test.passed ? 'Testler geçti. Diff inceleniyor.' : 'Testler tamamlanamadı. Diff ve test çıktısı inceleniyor.');
      run.review = clip(await this.agent(client, 'reviewer', [
        'Rolün kod inceleyici. Yalnızca oku, dosya değiştirme. Onaylı planı, gerçek diffi ve test sonucunu değerlendir.',
        'Türkçe yaz. Somut bulguları ve ilgili dosyaları belirt. Geçmeyen veya çalışmayan testleri başarılı gösterme.',
        run.task, ...run.plan, run.diff.slice(0, 36_000),
        JSON.stringify(run.test).slice(-22_000),
      ].join('\n')), 24_000);
      this.set('done', 'reviewer', run.test.passed ? 'Diff, test sonucu ve inceleme hazır.' : 'Rapor hazır. Test sonucu başarısız.');
    } finally {
      client.close();
    }
  }
}
