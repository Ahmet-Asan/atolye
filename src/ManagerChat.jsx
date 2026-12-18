import React, { useEffect, useRef, useState } from 'react';
import { FolderOpen, MessageSquare, Plus, Send } from 'lucide-react';

export function ManagerChat({ chat, directory, setProject, selectProject, provider, providerLabel, model, setModel, modelList, busy, action, onProvider }) {
  const [message, setMessage] = useState('');
  const log = useRef(null);
  const session = chat?.session;
  const pending = session?.phase === 'approval';
  const working = Boolean(session && !['idle', 'approval'].includes(session.phase));
  const latest = session?.messages.at(-1)?.id;
  useEffect(() => {
    const area = log.current;
    if (area) area.scrollTop = area.scrollHeight;
  }, [session?.id, latest]);

  return <section className="task panel manager-chat" aria-label="Yönetici sohbeti">
    <h2><MessageSquare size={20} /> Yönetici
      <button className="secondary chat-new" disabled={busy || working || !session} onClick={() => action('chat/select', { id: null })}><Plus size={15} /> Yeni sohbet</button>
    </h2>
    {chat?.items.length > 0 && <label>Sohbetler
      <select value={session?.id || ''} disabled={busy || working} onChange={(event) => action('chat/select', { id: event.target.value || null })}>
        <option value="">Yeni sohbet</option>
        {chat.items.map((item) => <option key={item.id} value={item.id}>{item.projectName} · {item.provider}{item.model ? ' · ' + item.model : ''}</option>)}
      </select>
    </label>}
    {!session && <>
      <div className="project-field">
        <label>Git deposu<input value={directory} onChange={(event) => setProject(event.target.value)} placeholder="Git deposunun tam yolu" /></label>
        {window.atolyeDesktop && <button className="secondary" onClick={() => selectProject()}><FolderOpen size={16} /> Seç</button>}
      </div>
    </>}
    <div className="chat-model">
      {!session && <button className="secondary" onClick={onProvider}>{providerLabel}</button>}
      <label>Yönetici modeli
        <input value={model} list="session-models" disabled={working || pending} onChange={(event) => setModel(event.target.value)} placeholder="Sağlayıcı varsayılanı" />
        <datalist id="session-models">{modelList.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</datalist>
      </label>
    </div>
    {session && <p className="chat-repo" title={session.worktree}>{session.projectName} · {providerLabel} · {session.model || 'Varsayılan model'}</p>}
    <div className="chat-log" ref={log} role="log" aria-live="polite">
      {session?.messages.map((entry) => <article key={entry.id} className={entry.role}>
        <b>{({ user: 'Sen', manager: 'Yönetici', system: 'Atölye' })[entry.role]}</b>
        <p>{entry.content}</p>
      </article>)}
      {!session && <p className="empty">Repoyu seçip Yöneticiye bir mesaj yaz.</p>}
      {working && <p role="status" className="chat-working">{{ planning: 'Yönetici düşünüyor…', delegating: 'Alt ajanlar çalışıyor…', summarizing: 'Yönetici raporları okuyor…' }[session.phase]}</p>}
    </div>
    {pending && <div className="chat-approval">
      <h3>Değişiklik planı</h3>
      <ol>{session.plan.map((step, index) => <li key={index}>{step}</li>)}</ol>
      {session.requests.some((entry) => entry.write) && <ul>{session.requests.filter((entry) => entry.write).map((entry, index) =>
        <li key={index}>{entry.name} · {entry.task}</li>)}</ul>}
      <div className="form-row">
        <button className="primary" disabled={busy} onClick={() => action('chat/approve', { approved: true })}>Onayla</button>
        <button className="secondary" disabled={busy} onClick={() => action('chat/approve', { approved: false })}>İptal</button>
      </div>
    </div>}
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (await action('chat/send', { content: message, cwd: directory, provider, model })) setMessage('');
    }}>
      <label>Mesaj<textarea value={message} rows={3} maxLength={8000} onChange={(event) => setMessage(event.target.value)} disabled={working || pending} /></label>
      <button className="primary" disabled={busy || working || pending || !message.trim() || (!session && !directory)}><Send size={16} /> Gönder</button>
    </form>
    {(session?.diff || session?.test) && <div className="chat-results">
      {session.diff && <details><summary>Git değişiklikleri</summary><pre>{session.diff}</pre></details>}
      {session.test && <details><summary>{session.test.passed ? 'Flutter testleri geçti' : 'Flutter testleri tamamlanamadı'}</summary>
        {session.test.steps.map((step) => <pre key={step.command}>{step.command + '\n' + step.output}</pre>)}
      </details>}
    </div>}
  </section>;
}
