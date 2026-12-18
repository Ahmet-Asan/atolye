import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OfficeRoster } from './roster.mjs';
import { active, baseline, Workshop } from './workshop.mjs';
import { availableModels, login, providerStatus } from './providers.mjs';

import { defaultOffice, defaultSeats, terrace, townSquare } from './default-office.mjs';
import { Conversations } from './conversation.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const profilePath = process.env.ATOLYE_PROFILE ? resolve(process.env.ATOLYE_PROFILE) : null;
const preset = profilePath ? JSON.parse(readFileSync(profilePath, 'utf8')) : {};
const trackSlots = Object.fromEntries(['board', 'welcome'].filter((id) => preset[id]?.media?.title).map((id) => [id, preset[id].media]));
const mediaPolicy = (Object.keys(trackSlots).length || preset.welcome?.ambient) ? "; media-src 'self'" : '';
const maxTrackSize = 40 * 1024 * 1024;
const workshop = new Workshop(
  process.env.ATOLYE_DATA || join(process.cwd(), '.atolye', basename(profilePath || 'public', '.json')),
  addCeremony,
  () => roster,
  () => appearance.agents,
);
const appearanceFile = join(workshop.data, 'appearance.json');
const boardFile = join(workshop.data, 'notes.json');
const ceremonyFile = join(workshop.data, 'welcomes.json');
const load = (file, fallback) => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback;
const defaults = { name: 'Atölye', team: '', accent: '#a3ebbb', agents: {}, members: [], city: terrace, square: townSquare, motionLibrary: '/motions.json', ...preset };
const primary = baseline.map((agent) => ({ ...agent, ...(!preset.office && defaultSeats[agent.id]), ...defaults.agents[agent.id] }));
const roster = new OfficeRoster(preset.office || defaultOffice, join(workshop.data, 'office.json'), primary);
let appearance = load(appearanceFile, {});
let notes = preset.board ? load(boardFile, []) : [];
let ceremonies = preset.welcome ? load(ceremonyFile, []) : [];
function addCeremony(agent, run) {
  if (!preset.welcome) return;
  ceremonies = [{ id: agent.id, name: agent.name, task: agent.task, project: run.projectName, date: new Date().toISOString() }, ...ceremonies];
  persist(ceremonyFile, ceremonies);
}
const conversations = new Conversations(workshop.data, {
  roster: () => roster, appearances: () => appearance.agents, onHire: addCeremony,
});
const port = Number(process.env.ATOLYE_PORT ?? 4174);
const host = '127.0.0.1';

function persist(file, data) {
  const temporary = file + '.tmp';
  writeFileSync(temporary, JSON.stringify(data, null, 2), { mode: 0o600 });
  renameSync(temporary, file);
}

let statusCache;
let statusAt = 0;
async function status(refresh) {
  if (refresh || !statusCache || Date.now() - statusAt > 30_000) {
    statusCache = providerStatus();
    statusAt = Date.now();
  }
  return statusCache;
}

function profile() {
  const agents = (roster?.people || primary).map((agent) => {
    const custom = agent.fixed ? {} : appearance.agents?.[agent.id];
    const result = { ...agent, ...custom, name: agent.fixedName ? agent.name : (custom?.name || agent.name) };
    const design = roster.designs.find(({ id }) => id === result.design);
    const desk = roster.desks.find(({ id }) => id === result.desk);
    return { ...result, sprite: design?.image, motion: design?.motion, coat: design?.coat, position: desk?.position || result.position };
  });
  return {
    ...defaults, ...appearance,
    wallSymbol: Boolean(preset.board?.symbol && (appearance.wallSymbol ?? true)),
    tracks: Object.fromEntries(Object.keys(trackSlots).map((id) => {
      const file = currentTrack(id);
      return [id, existsSync(file) ? statSync(file).mtimeMs : null];
    })),
    agents,
    office: roster ? { desks: roster.desks, emptyDesks: roster.emptyDesks, designs: roster.designs } : undefined,
  };
}

function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function json(response, value, code = 200) {
  response.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function payload(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new Error('JSON istek gövdesi gerekli.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 65_536) throw new Error('İstek çok büyük.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const types = {
  '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};

function staticFile(response, path) {
  const mime = types[extname(path)];
  if (!mime || !existsSync(path) || !statSync(path).isFile()) return json(response, { error: 'Dosya bulunamadı.' }, 404);
  response.writeHead(200, { 'content-type': mime });
  createReadStream(path).pipe(response);
}

function trackFile(id) {
  return join(workshop.data, `track-${id}.mp3`);
}

function currentTrack(id) {
  const local = trackFile(id);
  const bundled = trackSlots[id].file;
  if (existsSync(local) || !profilePath || !/^[a-z0-9-]+\.mp3$/.test(bundled || '')) return local;
  return join(dirname(profilePath), 'assets', bundled);
}

function streamTrack(request, response, file) {
  if (!existsSync(file)) return json(response, { error: 'MP3 henüz eklenmedi.' }, 404);
  const size = statSync(file).size;
  const range = request.headers.range;
  let start = 0;
  let end = size - 1;
  if (range) {
    const part = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!part || (!part[1] && !part[2])) {
      response.writeHead(416, { 'content-range': `bytes */${size}` }).end();
      return;
    }
    start = part[1] ? Number(part[1]) : Math.max(0, size - Number(part[2]));
    end = part[1] && part[2] ? Math.min(Number(part[2]), end) : end;
    if (start > end || start >= size) {
      response.writeHead(416, { 'content-range': `bytes */${size}` }).end();
      return;
    }
    response.setHeader('content-range', `bytes ${start}-${end}/${size}`);
  }
  response.writeHead(range ? 206 : 200, {
    'content-type': 'audio/mpeg',
    'accept-ranges': 'bytes',
    'content-length': end - start + 1,
    'cache-control': 'no-store',
  });
  createReadStream(file, { start, end }).pipe(response);
}

async function saveTrack(request, id) {
  if (request.headers['content-type'] !== 'audio/mpeg') throw new Error('Yalnızca MP3 dosyası yüklenebilir.');
  if (Number(request.headers['content-length']) > maxTrackSize) throw new Error('MP3 en fazla 40 MB olabilir.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxTrackSize) throw new Error('MP3 en fazla 40 MB olabilir.');
    chunks.push(chunk);
  }
  const audio = Buffer.concat(chunks);
  const tagged = audio.subarray(0, 3).toString('ascii') === 'ID3' && audio.length >= 10;
  const framed = audio.length >= 4 && audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0 && (audio[1] & 0x06) === 0x02;
  if (!tagged && !framed) throw new Error('Geçerli bir MP3 dosyası seçin.');
  const destination = trackFile(id);
  const temporary = destination + '.' + randomUUID() + '.tmp';
  writeFileSync(temporary, audio, { mode: 0o600 });
  renameSync(temporary, destination);
  return { version: statSync(destination).mtimeMs };
}

async function route(request, response) {
  const address = `${host}:${server.address().port}`;
  const local = `http://${address}`;
  if (request.headers.host !== address || request.headers['sec-fetch-site'] === 'cross-site' ||
      (request.headers.origin && request.headers.origin !== local)) {
    return json(response, { error: 'Bu hizmet yerel Atölye arayüzüne açıktır.' }, 403);
  }
  const url = new URL(request.url, local);
  const path = decodeURIComponent(url.pathname);
  const track = /^\/api\/tracks\/(board|welcome)$/.exec(path)?.[1];
  if (track && !Object.hasOwn(trackSlots, track)) return json(response, { error: 'Oda sesi bulunamadı.' }, 404);
  if (request.method === 'GET') {
    if (track) return streamTrack(request, response, currentTrack(track));
    if (path === '/api/state') return json(response, {
      conversation: conversations.snapshot(), run: workshop.run ?? null, profile: profile(), project: process.env.ATOLYE_PROJECT || '', notes, ceremonies,
    });
    if (path === '/api/models') return json(response, await availableModels(url.searchParams.get('provider'), root));
    if (path === '/api/providers') return json(response, await status(url.searchParams.has('refresh')));
    if (path.startsWith('/api/')) return json(response, { error: 'İşlem bulunamadı.' }, 404);
    if (path.startsWith('/profile/') && profilePath && /^\/profile\/[a-z\d-]+\.(jpg|png|webp|svg|mp3)$/i.test(path)) {
      return staticFile(response, join(dirname(profilePath), 'assets', basename(path)));
    }
    if (path === '/profile/motions.json' && profilePath) return staticFile(response, join(dirname(profilePath), 'assets', 'motions.json'));
    if (path === '/motions.json') return staticFile(response, join(dist, 'motions.json'));
    if (path === '/') return staticFile(response, join(dist, 'index.html'));
    if (/^\/(?:assets\/)?[a-z\d_.-]+\.(?:js|css|webp|png|svg|woff2)$/i.test(path)) return staticFile(response, join(dist, path));
    return json(response, { error: 'Sayfa bulunamadı.' }, 404);
  }

  if (request.method !== 'POST' || request.headers.origin !== local) {
    return json(response, { error: 'Yerel arayüz isteği gerekli.' }, 403);
  }
  if (track) return json(response, await saveTrack(request, track), 201);
  const data = await payload(request);
  switch (path) {
    case '/api/chat/send':
    case '/api/chat/select':
    case '/api/chat/approve': {
      if (active.has(workshop.run?.phase) || workshop.run?.phase === 'approval') throw new Error('Flutter görevi devam ediyor.');
      if (path.endsWith('/send')) await conversations.send(data);
      else if (path.endsWith('/select')) conversations.select(data.id);
      else {
        if (typeof data.approved !== 'boolean') throw new Error('Geçersiz plan onayı.');
        conversations.approve(data.approved);
      }
      return json(response, { ok: true }, 202);
    }
    case '/api/plan':
      if (conversations.busy || conversations.opening || conversations.session?.phase === 'approval') throw new Error('Yönetici sohbetinde bir görev devam ediyor.');
      return json(response, await workshop.start(data), 202);
    case '/api/approve':
      workshop.approve(data.id);
      return json(response, { ok: true }, 202);
    case '/api/cancel':
      workshop.cancel(data.id);
      return json(response, { ok: true });
    case '/api/login':
      await login(data.provider);
      return json(response, { ok: true });
    case '/api/appearance': {
      const name = text(data.name, 50);
      const accent = text(data.accent, 7);
      if (!name || !/^#[0-9a-f]{6}$/i.test(accent)) throw new Error('Geçerli bir atölye adı ve renk girin.');
      const agents = Object.fromEntries((roster?.people || primary).filter((agent) => !agent.fixed).map((agent) => {
        const input = data.agents?.[agent.id];
        const name = agent.fixedName ? agent.name : (text(typeof input === 'string' ? input : input?.name, 38) || agent.name);
        const design = roster?.designs.some((option) => option.id === input?.design && !option.reserved)
          ? input.design : appearance.agents?.[agent.id]?.design || agent.design;
        return [agent.id, { name, design }];
      }));
      appearance = { ...appearance, name, accent, agents };
      persist(appearanceFile, appearance);
      return json(response, profile());
    }
    case '/api/wall/symbol':
      if (!preset.board?.symbol) return json(response, { error: 'Duvar işareti bulunamadı.' }, 404);
      if (typeof data.visible !== 'boolean') return json(response, { error: 'Geçersiz görünürlük değeri.' }, 400);
      appearance = { ...appearance, wallSymbol: data.visible };
      persist(appearanceFile, appearance);
      return json(response, { visible: appearance.wallSymbol });
    case '/api/notes': {
      if (!preset.board) return json(response, { error: 'Not alanı bulunamadı.' }, 404);
      const note = text(data.note, 2000);
      if (!note || !['Sorun', 'Fikir', 'İç dökme'].includes(data.kind)) throw new Error('Bir not türü seçin ve notunuzu yazın.');
      notes = [{ id: randomUUID(), note, kind: data.kind, author: text(data.author, 45) || 'İsimsiz', date: new Date().toISOString(), resolved: false }, ...notes];
      persist(boardFile, notes);
      return json(response, notes, 201);
    }
    case '/api/notes/resolution': {
      if (!preset.board) return json(response, { error: 'Not alanı bulunamadı.' }, 404);
      const note = notes.find((entry) => entry.id === data.id);
      if (!note) throw new Error('Not bulunamadı.');
      note.resolved = data.resolved === true;
      persist(boardFile, notes);
      return json(response, notes);
    }
    default:
      return json(response, { error: 'İşlem bulunamadı.' }, 404);
  }
}

const server = createServer((request, response) => {
  response.setHeader('x-content-type-options', 'nosniff');
  response.setHeader('content-security-policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" + mediaPolicy);
  route(request, response).catch((error) => {
    if (!response.headersSent) json(response, { error: error.message }, 400);
    else response.destroy();
  });
});

export const ready = new Promise((complete, fail) => {
  if (!existsSync(join(dist, 'index.html'))) {
    fail(new Error('Atölye arayüzü için önce npm run build çalıştırın.'));
    return;
  }
  server.once('error', fail);
  server.listen(port, host, () => {
    const address = `http://${host}:${server.address().port}`;
    console.log(`Atölye: ${address}`);
    complete(address);
  });
});
if (!process.versions.electron) ready.catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
