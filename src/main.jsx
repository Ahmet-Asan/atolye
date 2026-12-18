import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Music2, ArrowDownRight, ArrowRight, Check, ChevronDown, ClipboardList, Code2, FileText, FolderOpen, FlaskConical, GitBranch, House, List, Maximize, MessageSquare, Minus, Play, Plus, Settings2, Users, X } from 'lucide-react';
import { createMotionBank, poseRate, readPose } from './rig-motion.mjs';
import { ManagerChat } from './ManagerChat.jsx';
import { currentPosition, homeOf, stepOffice } from './office-life.mjs';
import './workshop.css';

const running = ['planning', 'specialists', 'implementing', 'testing', 'reviewing'];
const phases = {
  planning: 'Plan hazırlanıyor', approval: 'Plan onaya hazır', specialists: 'Uzman görüşleri alınıyor',
  implementing: 'Uygulanıyor', testing: 'Test ediliyor', reviewing: 'İnceleniyor',
  done: 'Rapor hazır', failed: 'Görev yarıda kaldı', cancelled: 'Plan iptal edildi',
};
const panels = [['plan', 'Plan', FileText], ['diff', 'Diff', Code2], ['test', 'Test', FlaskConical], ['review', 'İnceleme', MessageSquare]];
const rooms = [
  { name: 'Yönetim', x: 20, y: 29 },
  { name: 'Planlama', x: 22, y: 67 },
  { name: 'Geliştirme', x: 71, y: 41 },
  { name: 'Test ve kalite', x: 72, y: 79 },
];
const characters = {
  manager: ['#3b6c55', '#ae7556', '#30251e'],
  developer: ['#c27651', '#d59b75', '#342623'],
  reviewer: ['#5c8a9c', '#84583f', '#241e1d'],
  specialist: ['#9277a9', '#ba8969', '#482f26'],
};
const activeRoles = { summarizing: 'manager', planning: 'manager', implementing: 'developer', testing: 'reviewer', reviewing: 'reviewer' };
const sample = 'Sayaca bir sıfırlama düğmesi ekle ve düğmeye basıldığında sayacın sıfıra döndüğünü widget testiyle doğrula.';
const clock = (time) => new Date(time).toLocaleTimeString('tr-TR');

async function api(path, data) {
  const response = await fetch('/api/' + path, data === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error);
  return value;
}

function statusFor(agent, run, presence) {
  const activity = { 'chair-pull': 'Sandalyeyi çekiyor', 'sitting-down': 'Oturuyor', 'chair-slide': 'Masaya yaklaşıyor',
    'standing-up': 'Masadan kalkıyor', reporting: 'Yöneticiye rapor veriyor', 'coffee-pickup': 'Kahve alıyor',
    'coffee-drink': 'Balkonda kahve içiyor', writing: 'Not yazıyor', 'square-rest': 'Meydanda dinleniyor', walking: 'Yürüyor', visiting: 'Molada', mourning: 'Duvarda', 'wall-touch': 'Duvarda', listening: 'Müzik dinliyor' }[presence?.pose];
  if (activity) return activity;
  if (agent.passive) return 'Ofiste dolaşıyor';
  if (agent.status) return { queued: 'Sırada', working: 'Çalışıyor', done: 'Tamamladı', failed: 'Yarıda' }[agent.status];
  if (agent.id === 'manager' && run?.phase === 'planning') return 'Planlıyor';
  if (agent.id === 'manager' && run?.phase === 'approval') return 'Onay bekliyor';
  if (agent.id === 'developer' && run?.phase === 'implementing') return 'Kod yazıyor';
  if (agent.id === 'reviewer' && ['reviewing', 'testing'].includes(run?.phase)) return 'Doğruluyor';
  return 'Hazır';
}

function useOfficeLife(people, run, profile) {
  const state = useRef(new Map());
  const current = useRef(null);
  const errands = useRef(new Map());
  const [clock, setClock] = useState(0);
  const [presence, setPresence] = useState(new Map());
  const working = new Set(people.filter((agent) => agent.status === 'working' || activeRoles[run?.phase] === agent.id).map(({ id }) => id));
  current.current = { people, working, rooms: { board: Boolean(profile?.board?.room), lower: Boolean(profile?.lowerFloor), city: Boolean(profile?.city), square: Boolean(profile?.square) } };
  useEffect(() => {
    const tick = () => {
      if (document.hidden) return;
      const now = performance.now();
      const { people, working, rooms } = current.current;
      state.current = stepOffice(state.current, people, working, rooms, now, Math.random, errands.current);
      setClock(Math.floor(now * poseRate / 1000));
      setPresence(new Map([...state.current].map(([id, position]) => [id, currentPosition(position, now)])));
    };
    tick();
    const timer = window.setInterval(tick, 1000 / poseRate);
    return () => window.clearInterval(timer);
  }, []);
  return { working, presence, clock, requestVisit(agent, floor, target) {
    errands.current.set(agent, { id: crypto.randomUUID(), floor, target });
  } };
}

// Feet anchor the character in the same depth order as the scenery.
const depthAt = (y) => 1 + Math.round(y * 2);

const bodyParts = ['torso', 'head', 'left-arm', 'right-arm', 'left-foot', 'right-foot'];
const chairPoses = new Set(['chair-pull', 'sitting-down', 'chair-slide', 'working', 'standing-up', 'writing']);
const fallbackBank = createMotionBank();

function useMotionLibrary(url) {
  const [library, setLibrary] = useState({});
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then((response) => response.ok ? response.json() : {}).then(setLibrary).catch(() => {});
    return () => controller.abort();
  }, [url]);
  return library;
}

function motionStyle(bank, pose, frameIndex, reduced) {
  const [x, y, tilt, height, head, leftLeg, rightLeg, leftArm, rightArm, chairX, chairY, itemY] = readPose(bank, pose, frameIndex, reduced);
  const { neck, hip, shoulder } = bank.anatomy;
  return {
    '--rig-x': x + '%', '--rig-y': y + '%', '--rig-tilt': tilt + 'deg', '--rig-scale': height / 100,
    '--rig-head': head + 'deg', '--rig-left-leg': leftLeg + 'deg', '--rig-right-leg': rightLeg + 'deg',
    '--rig-left-arm': leftArm + 'deg', '--rig-right-arm': rightArm + 'deg', '--rig-chair-x': (18 + chairX) + '%',
    '--rig-chair-y': chairY + '%', '--rig-item-y': itemY + '%',
    '--rig-neck': neck + '%', '--rig-hip': hip + '%', '--rig-shoulder': shoulder + '%',
  };
}

function Person({ agent, isWorking, presence, index, onSelect, library, clock, reduced }) {
  const [coat, skin, hair] = characters[agent.id] || characters.specialist;
  const [x, y] = presence?.point || homeOf(agent, index);
  const pose = presence?.pose || 'resting';
  const motion = isWorking && pose === 'resting' ? 'working' : pose;
  const animation = useRef({ pose: motion, at: clock });
  if (animation.current.pose !== motion) animation.current = { pose: motion, at: clock };
  const bank = library[agent.design] || fallbackBank;
  const frameIndex = Math.max(0, clock - animation.current.at);
  const rig = motionStyle(bank, motion, frameIndex, reduced);
  const hasChair = chairPoses.has(motion);
  const cups = presence?.prop === 'coffee' || ['coffee-pickup', 'coffee-drink'].includes(motion);
  return <button type="button" className={`person rig ${motion}`} title={agent.name}
    data-pose={motion} data-frame={frameIndex} aria-label={agent.name + ' kartını aç'} onClick={() => onSelect(agent.id)}
    style={{ left: x + '%', top: y + '%', '--coat': agent.coat || coat, '--skin': skin, '--hair': hair,
      zIndex: depthAt(y), '--perspective': 0.74 + y * 0.0035, '--facing': presence?.facing || 1, ...rig }}>
    <span className="person-shadow" />
    {hasChair && <span className="agent-chair" aria-hidden="true"><i /><i /></span>}
    <span className="person-body" aria-hidden="true">
      {agent.sprite ? <span className="sprite-frame">
        {bodyParts.map((part) =>
          <img key={part} className={`person-sprite ${part}`} src={agent.sprite} alt="" draggable="false" />)}
      </span> : <>
        <i className="person-leg left" /><i className="person-leg right" />
        <i className="person-torso" /><i className="person-arm left" /><i className="person-arm right" />
        {agent.avatar ? <img className="person-portrait" src={agent.avatar} alt="" draggable="false" /> : <i className="person-head" />}
      </>}
    </span>
    {cups && <span className="agent-cup" aria-hidden="true"><i /></span>}
    {['reporting', 'writing'].includes(pose) && <span className="agent-paper" aria-hidden="true" />}
    {pose === 'mourning' && <span className="person-tear" aria-hidden="true" />}
    {pose === 'listening' && <Music2 className="person-note" size={13} aria-hidden="true" />}
  </button>;
}

const officeForeground = [
  { depth: 58, points: [[37, 46], [41, 49], [52, 52], [61, 55], [62, 59], [48, 57], [36, 53]] },
  { depth: 63, points: [[61, 55], [68, 56], [81, 59], [96, 62], [95, 66], [84, 63], [70, 61], [61, 59]] },
  { depth: 83, points: [[33, 56], [41, 64], [42, 70], [40, 80], [37, 82], [39, 71], [37, 64], [32, 60]] },
  { depth: 92, points: [[54, 78], [55, 81], [73, 87], [90, 92], [89, 96], [54, 89], [53, 87]] },
];

function Office({ profile, agents, run, selected, onSelect, onBoard, noteCount, onWelcome, latest, floor, onFloor, expanded, onExpand, dialogOpen, onSymbol }) {
  const [zoom, setZoom] = useState(1);
  const map = useRef(null);
  const ambient = useRef(null);
  const [musicOn, setMusicOn] = useState(false);
  const [musicError, setMusicError] = useState(false);
  const guests = (profile?.officeGuests || []).flatMap((seat, index) => {
    const member = profile.members.find(({ url }) => url === seat.member);
    return member ? [{ ...member, id: `guest-${index}`, position: seat.position, room: seat.room, color: '#eab180', teamMember: true }] : [];
  });
  const people = [...agents, ...guests];
  const chosen = people.find(({ id }) => id === selected);
  const { working, presence, clock, requestVisit } = useOfficeLife(people, run, profile);
  const library = useMotionLibrary(profile?.motionLibrary);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [inspectedDesk, setInspectedDesk] = useState(null);
  const [visitNotice, setVisitNotice] = useState('');
  const visit = (spot) => {
    const available = people.filter((person) => !working.has(person.id) && person.status !== 'queued');
    const person = available.find(({ id }) => id === selected)
      || available.find(({ id }) => presence.get(id)?.floor === floor)
      || available[0];
    if (!person) {
      setVisitNotice('Şu anda mola için müsait ajan yok.');
      return;
    }
    requestVisit(person.id, floor, spot.id);
    setVisitNotice(person.name + ' · ' + spot.label);
  };
  const roomCount = (zone) => [...presence.values()].filter((person) => person.floor === zone).length;
  const song = profile?.welcome?.ambient && (profile.tracks?.welcome
    ? { title: profile.welcome.media.title, file: `/api/tracks/welcome?v=${profile.tracks.welcome}` }
    : profile.welcome.ambient);
  const ambientPlaying = musicOn && floor === 'lower' && !dialogOpen;
  useEffect(() => {
    const audio = ambient.current;
    if (!audio) return;
    if (ambientPlaying) {
      audio.volume = 0.28;
      audio.play().catch((error) => { if (error.name !== 'AbortError') setMusicError(true); });
    } else {
      audio.pause();
    }
  }, [ambientPlaying, song?.file]);
  const reset = () => { setZoom(1); map.current.scrollTo(0, 0); };
  const switchFloor = (target) => {
    reset();
    setInspectedDesk(null);
    setVisitNotice('');
    onSelect(null);
    onFloor(target);
  };
  useEffect(() => {
    setZoom(1);
    map.current?.scrollTo(0, 0);
  }, [floor]);

  const room = floor === 'lower' ? profile.lowerFloor : floor === 'board' ? profile.board.room : floor === 'city' ? profile.city : floor === 'square' ? profile.square : null;
  const scene = room?.image || profile?.officeImage || '/atelier.webp';
  const foreground = room?.foreground || (floor === 'upper' && !profile?.officeImage ? officeForeground : []);
  const polygon = (points) => `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(',')})`;
  const deskInView = profile?.office?.desks.find(({ id }) => id === inspectedDesk);
  const deskAgent = people.find((agent) => agent.desk === inspectedDesk);
  const showBoard = profile?.board && floor === (profile.board.room ? 'board' : 'upper');
  return <section className="office" aria-label="Atölye haritası">
    <div className="map" ref={map}>
      <div className="world" style={{ width: `${zoom * 100}%` }}>
        <img className="scene" src={scene}
          alt={room?.alt || 'Yönetim odası, planlama bölümü, geliştirme masaları ve test laboratuvarı olan izometrik ofis'} draggable="false" />
        {foreground.map(({ points, depth }, index) => <img key={index} className="scene foreground"
          src={scene} alt="" aria-hidden="true" draggable="false"
          style={{ clipPath: polygon(points), zIndex: depthAt(depth) }} />)}
        {floor === 'upper' && <>
          {profile?.office?.desks.map((desk) => {
            const person = people.find((agent) => agent.desk === desk.id);
            const pose = person && presence.get(person.id)?.pose;
            const atDesk = Boolean(person && working.has(person.id) && ['resting', 'sitting-down', 'chair-slide'].includes(pose));
            return <React.Fragment key={desk.id}>
              {desk.surface && atDesk && <img className="scene foreground desk-surface" src={scene} alt="" aria-hidden="true" draggable="false"
                style={{ clipPath: polygon(desk.surface.points), zIndex: depthAt(desk.surface.depth) }} />}
              {desk.surface?.kind === 'screen' && atDesk && <i className="desk-screen-light" aria-hidden="true"
                style={{ left: desk.marker[0] + '%', top: desk.marker[1] + '%', zIndex: depthAt(desk.surface.depth) }} />}
              <button type="button" className={`desk-marker${person ? ' occupied' : ''}`}
                style={{ left: desk.marker[0] + '%', top: desk.marker[1] + '%' }}
                title={person ? `Masa ${desk.id} · ${person.name}` : `Masa ${desk.id} · Boş`}
                aria-label={person ? `Masa ${desk.id}, ${person.name}` : `Masa ${desk.id}, boş`}
                aria-pressed={inspectedDesk === desk.id}
                onClick={() => { setInspectedDesk(desk.id); onSelect(person?.id || null); }}>
                {desk.id}
              </button>
            </React.Fragment>;
          })}
          {rooms.map((room) => <div key={room.name} className="station" style={{ left: `${room.x}%`, top: `${room.y}%` }}>
            {!profile?.office && agents.filter((agent) => agent.room === room.name).map((agent) =>
              <button className={`pin ${selected === agent.id ? 'selected' : ''}`} key={agent.id} style={{ '--role': agent.color }}
                onClick={() => onSelect(agent.id)} aria-pressed={selected === agent.id}>
                {agent.avatar ? <img src={agent.avatar} alt="" /> : <i />}
                {agent.name}
              </button>)}
            <span className="room-name">{room.name}</span>
          </div>)}
        </>}
        {people.map((agent, index) => {
          const location = presence.get(agent.id);
          return (location?.floor || 'upper') === floor && <Person key={agent.id} agent={agent} index={index}
            presence={location} isWorking={working.has(agent.id)} onSelect={onSelect} library={library} clock={clock} reduced={reduced} />;
        })}
        {room?.hotspots?.map((spot) => <button type="button" key={spot.id} className="scene-hotspot" title={spot.label}
          aria-label={spot.label} onClick={() => visit(spot)} style={{ left: spot.point[0] + '%', top: spot.point[1] + '%' }}>
          <span>{spot.label}</span>
        </button>)}
        {showBoard && <div className={`station note-station${floor === 'board' ? ' room-wall' : ''}`} style={{ left: `${profile.board.x}%`, top: `${profile.board.y}%` }}>
          <button className="note-wall" onClick={onBoard} aria-label={profile.board.title}>
            {profile.board.symbol && profile.wallSymbol && <i className="wall-symbol" role="img" aria-label="Davut Yıldızı">✡︎</i>}
            <span>{profile.board.title}</span>{noteCount > 0 && <b aria-label={noteCount + ' açık not'}>{noteCount}</b>}
          </button>
        </div>}
        {floor === 'lower' && profile.welcome && <div className="station stage" style={{ left: `${profile.welcome.x}%`, top: `${profile.welcome.y}%` }}>
          <button className="pin stage-pin" onClick={onWelcome}><Play size={15} /> {profile.welcome.action || profile.welcome.title}</button>
          {latest && <span className="stage-spotlight"><i />{latest.name} ekibe katıldı</span>}
        </div>}
      </div>
    </div>
    {song?.file && <audio ref={ambient} src={song.file} preload="none" loop />}
    {(profile?.lowerFloor || profile?.board?.room || profile?.city || profile?.square) && <nav className="floor-controls" aria-label="Ofis odaları">
      <button type="button" aria-pressed={floor === 'upper'} onClick={() => switchFloor('upper')}>Üst kat</button>
      {profile.city && <button type="button" aria-pressed={floor === 'city'} onClick={() => switchFloor('city')}>{profile.city.name}{roomCount('city') > 0 && <small>{roomCount('city')}</small>}</button>}
      {profile.square && <button type="button" aria-pressed={floor === 'square'} onClick={() => switchFloor('square')}>{profile.square.name}{roomCount('square') > 0 && <small>{roomCount('square')}</small>}</button>}
      {profile.lowerFloor && <button type="button" aria-pressed={floor === 'lower'} onClick={() => switchFloor('lower')}>{profile.lowerFloor.name}{roomCount('lower') > 0 && <small>{roomCount('lower')}</small>}</button>}
      {profile.board?.room && <button type="button" aria-pressed={floor === 'board'} onClick={() => switchFloor('board')}>{profile.board.room.name}{roomCount('board') > 0 && <small>{roomCount('board')}</small>}</button>}
    </nav>}
    {floor === 'upper' && profile?.office && <p className="desk-count" aria-label="Masa doluluğu">
      {profile.office.desks.length - profile.office.emptyDesks.length}/{profile.office.desks.length} masa dolu
    </p>}
    {floor === 'board' && profile.board.symbol && <button type="button" className="room-option" aria-pressed={profile.wallSymbol}
      onClick={onSymbol} aria-label="Davut Yıldızı'nı göster">{profile.wallSymbol ? 'Yıldızı gizle' : 'Yıldızı göster'}</button>}
    {floor === 'lower' && song && <div className="room-option room-audio">
      <button type="button" aria-pressed={musicOn && !musicError} title={song.title} onClick={() => {
        setMusicError(false);
        if (musicOn && !musicError) { setMusicOn(false); return; }
        if (ambient.current) {
          ambient.current.volume = 0.28;
          ambient.current.play().catch(() => setMusicError(true));
        }
        setMusicOn(true);
      }}><Music2 size={15} /> {musicOn && !musicError ? 'Müziği durdur' : 'Salon müziğini aç'}</button>
      {musicError && <small role="status">Ses başlatılamadı.</small>}
    </div>}
    <div className="map-controls">
      <button title="Yakınlaştır" aria-label="Yakınlaştır" onClick={() => setZoom((z) => Math.min(z + 0.25, 2.25))}><Plus size={16} /></button>
      <button title="Uzaklaştır" aria-label="Uzaklaştır" onClick={() => setZoom((z) => Math.max(z - 0.25, 1))}><Minus size={16} /></button>
      <button title="Tüm ofisi göster" aria-label="Tüm ofisi göster" onClick={reset}><House size={15} /></button>
      {profile?.wideOffice && <button title={expanded ? 'Ofis görünümünü küçült' : 'Ofis görünümünü büyüt'}
        aria-label={expanded ? 'Ofis görünümünü küçült' : 'Ofis görünümünü büyüt'} aria-pressed={expanded} onClick={onExpand}><Maximize size={15} /></button>}
    </div>
    {visitNotice && <p role="status" className="visit-notice">{visitNotice}</p>}
    {deskInView && !deskAgent && floor === 'upper' && <div className="agent-detail">
      <button className="icon close" aria-label="Masa kartını kapat" onClick={() => setInspectedDesk(null)}><X size={17} /></button>
      <strong>Masa {deskInView.id}</strong><p>{deskInView.room} · Boş</p>
    </div>}
    {chosen && <div className="agent-detail" style={{ '--role': chosen.color }}>
      <button className="icon close" aria-label="Ajan kartını kapat" onClick={() => onSelect(null)}><X size={17} /></button>
      <div className="agent-name">{chosen.avatar && <img src={chosen.avatar} alt="" />}<strong>{chosen.name}</strong></div>
      <p><i />{chosen.teamMember ? chosen.role : statusFor(chosen, run, presence.get(chosen.id))} <span>· {chosen.desk ? `Masa ${chosen.desk}` : chosen.room}</span></p>
      {chosen.role && !chosen.teamMember && <small>{chosen.role}</small>}
      {chosen.task && <small>{chosen.task}</small>}
      {chosen.report && <details><summary>Uzman görüşü</summary><pre>{chosen.report}</pre></details>}
    </div>}
  </section>;
}

function Progress({ phase }) {
  const index = [[], ['planning'], ['approval'], ['specialists', 'implementing'], ['testing', 'reviewing']].findIndex((group) => group.includes(phase));
  return <ol className="progress" aria-label="Görev aşamaları">
    {['Plan', 'Onay', 'Uygulama', 'Test ve inceleme'].map((label, i) => <li key={label}
      className={phase === 'done' || index > i + 1 ? 'complete' : index === i + 1 ? 'current' : ''}>
      <i>{(phase === 'done' || index > i + 1) && <Check size={13} strokeWidth={3} />}</i>{label}
    </li>)}
  </ol>;
}

function Timeline({ events, names }) {
  return <section className="timeline panel">
    <h2><List size={18} /> İş günlüğü</h2>
    {events.length ? <ol>{[...events].reverse().map((event, i) => <li key={i}>
      <time>{clock(event.time)}</time><b>{names[event.agent] || 'Sistem'}</b><ArrowDownRight size={13} /><span>{event.message}</span>
    </li>)}</ol> : <p>Görev başladığında ekip hareketleri burada görünür.</p>}
  </section>;
}

function Result({ tab, run, action }) {
  if (!run) return <p className="empty">Plan ve çalışma sonuçları burada görünecek.</p>;
  if (tab === 'plan') return <div className="result">
    <div className={`status ${run.phase === 'failed' ? 'danger' : ''}`}><b>{phases[run.phase]}</b>{run.error && <p>{run.error}</p>}</div>
    {run.plan && <ol className="steps">{run.plan.map((step, index) => <li key={index}>{step}</li>)}</ol>}
    {run.phase === 'approval' && <>
      <p className="muted">Onaydan sonra kod ve Flutter testleri ayrı Git çalışma kopyasında çalıştırılır.</p>
      <button className="primary" onClick={() => action('approve', { id: run.id })}><Check size={18} /> Planı onayla</button>
      <button className="text" onClick={() => action('cancel', { id: run.id })}>Planı iptal et</button>
    </>}
  </div>;
  if (tab === 'diff') return run.diff ? <div className="result">
    <p className="muted mono">{run.stat}</p>
    <pre className="diff">{run.diff.split('\n').map((line, i) => <span key={i} className={line.startsWith('+') ? 'add' : line.startsWith('-') ? 'delete' : ''}>{line}{'\n'}</span>)}</pre>
    <details><summary>Git çalışma kopyası</summary><code>{run.worktree}</code></details>
  </div> : <p className="empty">{run.phase === 'done' ? 'Git dosya değişikliği bulunamadı.' : 'Diff uygulamadan sonra görünür.'}</p>;
  if (tab === 'test') return run.test ? <div className="result">
    <div className={`status ${run.test.passed ? '' : 'danger'}`}><b>{run.test.passed ? 'Testler geçti' : 'Testler geçmedi'}</b></div>
    {run.test.steps.map((step) => <details key={step.command} open><summary>{step.command} · {step.exitCode ?? 'kesildi'}</summary><pre>{step.output}</pre></details>)}
  </div> : <p className="empty">Flutter testleri tamamlandığında sonuç burada görünür.</p>;
  return run.review ? <div className="result">
    <pre className="prose">{run.review}</pre>
    {run.implementation && <details><summary>Geliştirici özeti</summary><pre className="prose">{run.implementation}</pre></details>}
  </div> : <p className="empty">İnceleyici raporu uygulama ve testlerden sonra görünür.</p>;
}

function Dialog({ title, icon: Icon, onClose, children }) {
  const element = useRef(null);
  useEffect(() => { element.current.showModal(); }, []);
  return <dialog ref={element} aria-label={title} onCancel={onClose} onClick={(event) => { if (event.target === element.current) onClose(); }}>
    <div className="dialog-inner">
      <header><h2><Icon size={20} /> {title}</h2><button className="icon" aria-label="Kapat" onClick={onClose}><X size={19} /></button></header>
      {children}
    </div>
  </dialog>;
}

function Track({ media, slot, version, announcement }) {
  const [uploadedVersion, setUploadedVersion] = useState(0);
  const [announcing, setAnnouncing] = useState(Boolean(announcement));
  const song = useRef(null);
  const loaded = Math.max(version || 0, uploadedVersion);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  if (!media) return null;

  async function upload(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      if (file.size > 40 * 1024 * 1024) throw new Error('MP3 en fazla 40 MB olabilir.');
      const response = await fetch(`/api/tracks/${slot}`, {
        method: 'POST', headers: { 'Content-Type': 'audio/mpeg' }, body: file,
      });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error);
      setUploadedVersion(value.version);
    } catch (error) {
      setError(error.message);
    } finally {
      input.value = '';
      setUploading(false);
    }
  }

  function finishAnnouncement() {
    setAnnouncing(false);
    song.current?.play().catch(() => {});
  }

  return <section className="track"  aria-label="Oynatılan müzik">
    <div><Music2 size={17} /><strong>{media.title}</strong></div>
    {announcing && <audio src={announcement} autoPlay controls aria-label="AM0, hoş geldin"
      onEnded={finishAnnouncement} onError={finishAnnouncement} />}
    {loaded
      ? <audio key={loaded} ref={song} autoPlay={!announcing} controls src={`/api/tracks/${slot}?v=${loaded}`}
          aria-label={media.title} onError={() => setError('MP3 oynatılamadı. Başka bir dosya seçin.')} />
      : <p className="muted">Bu oda için bir MP3 dosyası seçin.</p>}
    {error && <p className="alert" role="alert">{error}</p>}
    <label className="track-file">{uploading ? 'Yükleniyor…' : loaded ? 'MP3’ü değiştir' : 'MP3 seç'}
      <input type="file" accept=".mp3,audio/mpeg" disabled={uploading} onChange={upload} />
    </label>
  </section>;
}

function Notes({ notes, action, profile, version }) {
  const [kind, setKind] = useState('Sorun');
  const [note, setNote] = useState('');
  const [author, setAuthor] = useState('');
  return <div className="wall">
    <Track media={profile.media} slot="board" version={version} />
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (await action('notes', { kind, author, note })) setNote('');
    }}>
      <div className="form-row">
        <label>Tür<select value={kind} onChange={(e) => setKind(e.target.value)}><option>Sorun</option><option>Fikir</option><option>İç dökme</option></select></label>
        <label>İsim <small>(isteğe bağlı)</small><input value={author} onChange={(e) => setAuthor(e.target.value)} maxLength="45" /></label>
      </div>
      <label>{profile.prompt || 'Notunuz'}<textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength="2000" required rows="3" /></label>
      <button className="primary" type="submit"><Plus size={17} /> Not bırak</button>
    </form>
    {notes.length ? notes.map((entry) => <article className={entry.resolved ? 'resolved' : ''} key={entry.id}>
      <div><b>{entry.kind}</b><span>{entry.author} · {new Date(entry.date).toLocaleDateString('tr-TR')}</span></div>
      <p>{entry.note}</p>
      <button className="text" onClick={() => action('notes/resolution', { id: entry.id, resolved: !entry.resolved })}>
        {entry.resolved ? 'Yeniden aç' : 'Çözüldü olarak işaretle'}
      </button>
    </article>) : <p className="muted">{profile.empty || 'Henüz not yok.'}</p>}
  </div>;
}

function Welcome({ ceremonies, profile, version }) {
  return <section className="welcome-list">
    <Track media={profile.media} slot="welcome" version={version} announcement={profile.announcement} />
    {ceremonies.length ? ceremonies.map((entry) => <article key={entry.id}>
      <Music2 size={18} />
      <div><h3>{entry.name} ekibe katıldı</h3>
        <time>{new Date(entry.date).toLocaleString('tr-TR')} · {entry.project}</time>
        <p>{entry.task}</p>
      </div>
    </article>) : <p className="muted">{profile.empty || 'Henüz bir katılım kaydı yok.'}</p>}
  </section>;
}

function DesignChoice({ agent, designs }) {
  const [choice, setChoice] = useState(agent.design || '');
  const design = designs.find(({ id }) => id === choice);
  return <label className="design-choice">Karakter
    <select name={`design-${agent.id}`} value={choice} onChange={(event) => setChoice(event.target.value)}>
      <option value="">Varsayılan</option>
      {designs.filter((option) => !option.reserved).map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}
    </select>
    {design && <img src={design.image} alt="" />}
  </label>;
}

function Settings({ profile, action, members }) {
  return <>
    <form onSubmit={(event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const agents = Object.fromEntries(profile.agents.filter((agent) => !agent.fixed).map((agent) => [
        agent.id, { name: values[agent.id], design: values[`design-${agent.id}`] },
      ]));
      action('appearance', { name: values.name, accent: values.accent, agents });
    }}>
      <div className="form-row"><label>Atölye adı<input name="name" defaultValue={profile.name} maxLength="50" required /></label>
      <label>Vurgu rengi<input type="color" name="accent" defaultValue={profile.accent} /></label></div>
      {profile.agents.map((agent) => agent.fixed
        ? <p className="muted" key={agent.id}>{agent.name} · Sabit görünüm</p>
        : <div className="agent-settings" key={agent.id}>
            <label>{agent.role || agent.room}<input name={agent.id} defaultValue={agent.name} maxLength="38" required disabled={agent.fixedName} /></label>
            {profile.office && <DesignChoice agent={agent} designs={profile.office.designs} />}
          </div>)}
      <button type="submit" className="primary"><Check size={17} /> Görünümü kaydet</button>
    </form>
    {members?.length > 0 && <section className="members"><h3><Users size={18} /> Ekip</h3>{members.map((member) => <a key={member.name} href={member.url} target="_blank" rel="noreferrer">
      <img src={member.avatar} alt="" /><span><b>{member.name}</b><small>{member.role}</small></span><ArrowRight size={15} />
    </a>)}</section>}
  </>;
}

function App() {
  const [state, setState] = useState(null);
  const [providers, setProviders] = useState({});
  const [provider, setProvider] = useState('codex');
  const [project, setProject] = useState(null);
  const [task, setTask] = useState('');
  const [tab, setTab] = useState('plan');
  const [selected, setSelected] = useState(null);
  const [floor, setFloor] = useState('upper');
  const [expanded, setExpanded] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    let timer;
    async function poll() {
      try {
        const result = await api('state');
        if (live) setState(result);
      } catch (error) {
        if (live) setError(error.message);
      }
      if (live) timer = setTimeout(poll, 1300);
    }
    poll();
    api('providers').then((value) => { if (live) setProviders(value); }).catch((error) => { if (live) setError(error.message); });
    return () => { live = false; clearTimeout(timer); };
  }, []);

  const [view, setView] = useState('chat');
  const [model, setModel] = useState('');
  const [modelList, setModelList] = useState([]);
  const conversation = state?.conversation;
  const session = conversation?.session;
  const modelProvider = session?.provider || provider;
  const run = state?.run;
  const work = view === 'chat' ? session : run;
  useEffect(() => {
    let current = true;
    setModelList([]);
    api('models?provider=' + encodeURIComponent(modelProvider)).then((value) => {
      if (current) setModelList(value.models);
    }).catch(() => {});
    return () => { current = false; };
  }, [modelProvider]);
  useEffect(() => {
    setModel(session?.model || '');
  }, [session?.id, session?.model]);
  const profile = state?.profile;
  const active = running.includes(run?.phase);
  const waiting = run?.phase === 'approval';
  const locked = busy || active || waiting;
  const directory = project ?? session?.project ?? state?.project ?? '';
  const assignments = new Map((work?.agents || []).map((agent) => [agent.id, agent]));
  const agents = [...(profile?.agents || []).map((person) => {
    const assignment = assignments.get(person.id);
    assignments.delete(person.id);
    return assignment ? { ...person, task: assignment.task, report: assignment.report, reportId: assignment.reportId, status: assignment.status } : person;
  }), ...assignments.values()];
  const names = Object.fromEntries(agents.map(({ id, name }) => [id, name]));
  const info = providers[provider];
  const goToBoard = () => {
    if (profile.board.room) {
      setFloor('board');
      setSelected(null);
    } else {
      setDialog('board');
    }
  };

  useEffect(() => {
    if (!profile) return;
    document.title = profile.name;
    document.documentElement.style.setProperty('--accent', profile.accent);
  }, [profile?.name, profile?.accent]);

  async function action(path, data) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api(path, data);
      setState(await api('state'));
      if (path === 'login') setNotice('Oturum açma komutu terminalde açıldı. Bitince bağlantıyı yenileyin.');
      return true;
    } catch (error) {
      setError(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function selectProject(sampleProject = false) {
    setError('');
    try {
      const path = sampleProject ? await window.atolyeDesktop.createSample() : await window.atolyeDesktop.chooseProject();
      if (!path) return;
      setProject(path);
      if (sampleProject) setTask(sample);
    } catch (error) {
      setError(error.message);
    }
  }

  async function refresh() {
    try { setProviders(await api('providers?refresh')); } catch (error) { setError(error.message); }
  }

  return <>
    <div className="topbar">
      <div className="brand">{profile?.logo ? <img src={profile.logo} alt="" /> : <House size={25} />}<strong>{profile?.name || 'Atölye'}</strong>
        {profile?.team && <span>{profile.team}</span>}</div>
      <nav>
        <button onClick={() => setDialog('provider')}><i className={info?.ready ? 'online' : ''} /> {info?.label || 'Codex'} <span className="connection">{info?.ready ? 'bağlı' : 'bağlantısı'}</span><ChevronDown size={14} /></button>
        {profile?.board && <button aria-label={profile.board.title} onClick={goToBoard}><MessageSquare size={16} /><span>{profile.board.title}</span></button>}
        <button onClick={() => setDialog('appearance')}><Settings2 size={17} /><span>Görünüm</span></button>
      </nav>
    </div>
    <main>
      <header className="page-heading">
        <div><h1>{view === 'chat' ? 'Ajan Atölyesi' : 'Flutter tezgâhı'}</h1>
          <div className="tabs view-switch"><button aria-pressed={view === 'chat'} onClick={() => setView('chat')}>Yönetici sohbeti</button>
            <button aria-pressed={view === 'flutter'} onClick={() => setView('flutter')}>Flutter görevi</button></div></div>
        <span className="repo-tag" title={directory}><GitBranch size={17} /> {directory ? directory.split('/').filter(Boolean).at(-1) : 'Depo seçilmedi'}</span>
      </header>
      {error && !dialog && <p role="alert" className="alert">{error}</p>}
      <div className={`workspace${profile?.wideOffice ? ' wide-office' : ''}${expanded ? ' expanded' : ''}`}>
        <div className="workspace-left">
          <Office profile={profile} agents={agents} run={work} selected={selected} onSelect={setSelected}
            onBoard={() => setDialog('board')} noteCount={state?.notes.filter((note) => !note.resolved).length || 0}
            onWelcome={() => setDialog('welcome')} latest={state?.ceremonies[0]} floor={floor} onFloor={setFloor}
            expanded={expanded} onExpand={() => setExpanded((value) => !value)} dialogOpen={Boolean(dialog)}
            onSymbol={() => action('wall/symbol', { visible: !profile.wallSymbol })} />
          {view === 'flutter' && <Progress phase={run?.phase} />}
          <Timeline events={work?.events || []} names={names} />
        </div>
        {view === 'chat' ? <ManagerChat chat={conversation} directory={directory} setProject={setProject} selectProject={selectProject}
          provider={provider} providerLabel={providers[session?.provider || provider]?.label || session?.provider || 'Codex'}
          model={model} setModel={setModel} modelList={modelList} busy={busy || active || waiting} action={action}
          onProvider={() => setDialog('provider')} /> : <section className="task panel">
          <h2><ClipboardList size={21} /> Görev</h2>
          <form onSubmit={(event) => {
            event.preventDefault();
            setTab('plan');
            action('plan', { cwd: directory, task, provider });
          }}>
            <div className="project-field">
              <label>1. Flutter deposu<input placeholder="Git deposunun tam yolu" value={directory} onChange={(e) => setProject(e.target.value)} disabled={locked} required /></label>
              {window.atolyeDesktop && <button type="button" className="secondary" disabled={locked} onClick={() => selectProject()} aria-label="Flutter depo klasörünü seç"><FolderOpen size={17} /> Seç</button>}
            </div>
            {window.atolyeDesktop && !locked && !directory && <button type="button" className="text example" onClick={() => selectProject(true)}>Flutter örneğiyle dene</button>}
            <label>2. Ne yapılacak?<textarea value={(active || waiting) ? run.task : task} onChange={(e) => setTask(e.target.value)} disabled={locked} placeholder={state?.project ? sample : 'Flutter projesindeki değişikliği tarif edin.'} rows="4" required maxLength="8000" /></label>
            {state?.project && !task && !locked && <button type="button" className="text example" onClick={() => setTask(sample)} disabled={locked}>Örnek görevi kullan</button>}
            <button className="primary" type="submit" disabled={locked || !task.trim() || !directory}><Play size={17} />{active ? phases[run.phase] : 'Plan oluştur'}</button>
          </form>
          <div className="tabs" aria-label="Görev sonuçları">
            {panels.map(([id, label, Icon]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={16} /> {label}</button>)}
          </div>
          <Result tab={tab} run={run} action={action} />
        </section>}
      </div>
    </main>
    {dialog && <Dialog title={{ board: profile?.board?.title, welcome: profile?.welcome?.title, appearance: 'Görünüm', provider: 'Sağlayıcı bağlantısı' }[dialog]}
      icon={{ board: MessageSquare, welcome: Music2, appearance: Settings2, provider: Code2 }[dialog]} onClose={() => { setDialog(null); setError(''); setNotice(''); }}>
      {error && <p className="alert" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      {dialog === 'board' && <Notes notes={state?.notes || []} action={action} profile={profile.board} version={profile.tracks?.board} />}
      {dialog === 'welcome' && <Welcome ceremonies={state?.ceremonies || []} profile={profile.welcome} version={profile.tracks?.welcome} />}
      {dialog === 'appearance' && profile && <Settings profile={profile} action={action} members={profile.members} />}
      {dialog === 'provider' && <>
        {Object.entries(providers).map(([id, option]) => <label className="provider" key={id}>
          <input type="radio" checked={provider === id} onChange={() => { setProvider(id); setModel(''); setNotice(''); }} disabled={locked} name="provider" />
          <span><b>{option.label}</b><small>{option.hint}</small></span>
          <span className="provider-state">{!option.installed ? 'CLI bulunamadı' : option.ready ? 'Bağlı' : option.ready === null ? 'Oturum görevde doğrulanır' : 'Bağlantı gerekli'}</span>
        </label>)}
        <div className="form-row buttons">
          <button className="primary" disabled={busy || !info?.installed && provider !== 'claude'} onClick={() => action('login', { provider })}>{info?.login || 'Giriş'}</button>
          <button className="secondary" onClick={refresh}>Bağlantıyı yenile</button>
        </div>
      </>}
    </Dialog>}
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
