import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Send,
  Plus,
  Search,
  Megaphone,
  Trash2,
  ArrowLeft,
  AlertCircle,
  Check,
  MessageSquare
} from 'lucide-react';
import { api } from './api';
import { Avatar } from './ClubBadge';

/* =====================================================
   MESSAGES
   Works in every dashboard (Super Admin, LGA Admin, Club,
   Player). Who you can message is decided by the server.
===================================================== */

const ROLE_LABELS = {
  super_admin: 'Administrator',
  lga_admin: 'LGA Admin',
  club: 'Club',
  player: 'Player'
};

export function useUnreadMessages(intervalMs = 45000) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let active = true;

    async function check() {
      if (document.hidden || !localStorage.getItem('tamaula_token')) return;

      try {
        const data = await api('/messages/unread-count');
        if (active) setCount(Number(data.count) || 0);
      } catch {
        // Ignore: the badge is a convenience.
      }
    }

    check();
    const timer = setInterval(check, intervalMs);
    window.addEventListener('tamaula-messages-changed', check);

    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('tamaula-messages-changed', check);
    };
  }, [intervalMs]);

  return count;
}

function timeLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();

  return sameDay
    ? date.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
}

const css = `
.msg { --m-bg:#0b1226; --m-panel:#111b36; --m-border:#25335a; --m-text:#e9eef9; --m-muted:#9aa9c8; --m-accent:#f0a53a; --m-accent-text:#0a1533; --m-mine:#1c3b81; --m-theirs:#1a2748; --m-danger:#ff8a80;
  display:grid; grid-template-columns:320px 1fr; min-height:540px; border:1px solid var(--m-border); border-radius:12px; overflow:hidden; background:var(--m-panel); color:var(--m-text); }
.msg.light { --m-bg:#f4f7fb; --m-panel:#ffffff; --m-border:#dbe4f2; --m-text:#14213d; --m-muted:#5a6b8c; --m-accent:#1c3b81; --m-accent-text:#ffffff; --m-mine:#dbe7fb; --m-theirs:#edf1f8; --m-danger:#b42318; }
.msg * { box-sizing:border-box; }
.msg-side { border-right:1px solid var(--m-border); display:flex; flex-direction:column; min-width:0; max-height:640px; }
.msg-side-head { padding:14px; border-bottom:1px solid var(--m-border); display:flex; gap:8px; }
.msg-btn { background:var(--m-accent); color:var(--m-accent-text); border:0; border-radius:8px; padding:10px 13px; font:inherit; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; gap:6px; align-items:center; justify-content:center; }
.msg-btn.ghost { background:transparent; color:var(--m-text); border:1px solid var(--m-border); }
.msg-btn:disabled { opacity:.5; cursor:not-allowed; }
.msg-list { overflow-y:auto; flex:1; }
.msg-row { width:100%; text-align:left; background:transparent; border:0; border-bottom:1px solid var(--m-border); padding:13px 14px; cursor:pointer; color:inherit; font:inherit; display:grid; gap:3px; }
.msg-row:hover, .msg-row.active { background:var(--m-bg); }
.msg-row-inner { display:flex; gap:12px; align-items:center; }
.msg-row-text { display:grid; gap:3px; min-width:0; flex:1; }
.msg-contact { display:flex !important; align-items:center; gap:12px; }
.msg-row-top { display:flex; justify-content:space-between; gap:8px; align-items:center; }
.msg-row b { font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.msg-row small { color:var(--m-muted); font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.msg-dot { background:var(--m-accent); color:var(--m-accent-text); border-radius:99px; font-size:10px; font-weight:900; padding:2px 7px; }
.msg-role { font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:.05em; color:var(--m-muted); }
.msg-main { display:flex; flex-direction:column; min-width:0; max-height:640px; }
.msg-main-head { padding:14px 16px; border-bottom:1px solid var(--m-border); display:flex; align-items:center; gap:10px; }
.msg-main-head h4 { margin:0; font-size:15px; }
.msg-thread { flex:1; overflow-y:auto; padding:16px; display:flex; flex-direction:column; gap:10px; background:var(--m-bg); }
.msg-bubble { max-width:78%; padding:10px 13px; border-radius:12px; font-size:14px; line-height:1.5; white-space:pre-wrap; word-break:break-word; background:var(--m-theirs); }
.msg-bubble.mine { align-self:flex-end; background:var(--m-mine); }
.msg-bubble small { display:block; margin-top:5px; font-size:10px; color:var(--m-muted); }
.msg-bubble .subj { font-weight:800; display:block; margin-bottom:3px; }
.msg-composer { border-top:1px solid var(--m-border); padding:12px; display:grid; gap:8px; }
.msg-composer input, .msg-composer textarea, .msg-composer select, .msg-search input, .msg-panel input, .msg-panel textarea, .msg-panel select { width:100%; background:var(--m-bg); color:var(--m-text); border:1px solid var(--m-border); border-radius:8px; padding:10px 12px; font:inherit; font-size:14px; }
.msg-composer textarea, .msg-panel textarea { resize:vertical; min-height:70px; }
.msg-composer-actions { display:flex; justify-content:space-between; align-items:center; gap:10px; }
.msg-count { font-size:11px; color:var(--m-muted); }
.msg-empty { margin:auto; text-align:center; color:var(--m-muted); padding:30px; display:grid; gap:8px; justify-items:center; align-content:center; }
.msg-panel { padding:16px; display:grid; gap:12px; overflow-y:auto; }
.msg-panel h4 { margin:0; }
.msg-search { position:relative; }
.msg-search svg { position:absolute; left:11px; top:11px; color:var(--m-muted); }
.msg-search input { padding-left:34px; }
.msg-contact { width:100%; text-align:left; background:transparent; border:1px solid var(--m-border); border-radius:8px; padding:10px 12px; cursor:pointer; color:inherit; font:inherit; display:grid; gap:2px; }
.msg-contact:hover { border-color:var(--m-accent); }
.msg-alert { display:flex; gap:8px; align-items:center; padding:10px 12px; border-radius:8px; font-size:13px; border:1px solid var(--m-border); margin:10px 12px 0; }
.msg-alert.error { color:var(--m-danger); border-color:var(--m-danger); }
.msg-alert.ok { color:var(--m-accent); border-color:var(--m-accent); }
.msg-back { display:none; }
@media (max-width: 800px) {
  .msg { grid-template-columns:1fr; }
  .msg.has-open .msg-side { display:none; }
  .msg:not(.has-open) .msg-main { display:none; }
  .msg-back { display:inline-flex; }
}
`;

export default function Messages({ theme = 'dark' }) {
  const [conversations, setConversations] = useState([]);
  const [activeUser, setActiveUser] = useState(null); // { id, name, role, label? }
  const [thread, setThread] = useState([]);
  const [mode, setMode] = useState('thread'); // thread | new | broadcast

  const [contacts, setContacts] = useState([]);
  const [audiences, setAudiences] = useState([]);
  const [search, setSearch] = useState('');

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState('');

  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const threadEnd = useRef(null);
  const activeId = activeUser?.id;

  const loadConversations = useCallback(async () => {
    try {
      const data = await api('/messages/conversations');
      setConversations(data.conversations || []);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  const loadThread = useCallback(async id => {
    if (!id) return;

    try {
      const data = await api(`/messages/thread/${id}`);
      setThread(data.messages || []);
      window.dispatchEvent(new Event('tamaula-messages-changed'));
    } catch (e) {
      setError(e.message);
    }
  }, []);

  // First load + gentle refresh while the page is open.
  useEffect(() => {
    loadConversations();

    const timer = setInterval(() => {
      if (document.hidden) return;
      loadConversations();
      if (activeId) loadThread(activeId);
    }, 20000);

    return () => clearInterval(timer);
  }, [loadConversations, loadThread, activeId]);

  useEffect(() => {
    api('/messages/contacts')
      .then(data => setAudiences(data.broadcastAudiences || []))
      .catch(() => setAudiences([]));
  }, []);

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ block: 'end' });
  }, [thread, mode]);

  // Contact search (waits briefly after typing).
  useEffect(() => {
    if (mode !== 'new') return undefined;

    const timer = setTimeout(async () => {
      try {
        const data = await api(`/messages/contacts?q=${encodeURIComponent(search)}`);
        setContacts(data.contacts || []);
      } catch (e) {
        setError(e.message);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [search, mode]);

  function open(user) {
    setError('');
    setNotice('');
    setActiveUser(user);
    setMode('thread');
    setThread([]);
    setSubject('');
    setBody('');
    loadThread(user.id);
  }

  async function send(e) {
    e.preventDefault();
    if (!body.trim() || !activeId) return;

    setSending(true);
    setError('');

    try {
      await api('/messages', {
        method: 'POST',
        body: JSON.stringify({ recipientId: activeId, subject, body })
      });

      setBody('');
      setSubject('');
      await Promise.all([loadThread(activeId), loadConversations()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function sendBroadcast(e) {
    e.preventDefault();
    setSending(true);
    setError('');
    setNotice('');

    try {
      const result = await api('/messages/broadcast', {
        method: 'POST',
        body: JSON.stringify({ audience, subject, body })
      });

      setNotice(result.message);
      setBody('');
      setSubject('');
      await loadConversations();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function removeConversation() {
    if (!activeId) return;
    if (!window.confirm('Remove this conversation from your inbox? The other person keeps their copy.')) return;

    try {
      await api(`/messages/thread/${activeId}`, { method: 'DELETE' });
      setActiveUser(null);
      setThread([]);
      await loadConversations();
      window.dispatchEvent(new Event('tamaula-messages-changed'));
    } catch (err) {
      setError(err.message);
    }
  }

  const hasOpen = Boolean(activeUser) || mode !== 'thread';

  return (
    <div className={`msg ${theme === 'light' ? 'light' : ''} ${hasOpen ? 'has-open' : ''}`}>
      <style>{css}</style>

      {/* ---------- conversation list ---------- */}
      <aside className="msg-side">
        <div className="msg-side-head">
          <button
            type="button"
            className="msg-btn"
            style={{ flex: 1 }}
            onClick={() => {
              setMode('new');
              setActiveUser(null);
              setSearch('');
              setError('');
              setNotice('');
            }}
          >
            <Plus size={14} /> New message
          </button>

          {audiences.length > 0 && (
            <button
              type="button"
              className="msg-btn ghost"
              title="Send one message to a whole group"
              onClick={() => {
                setMode('broadcast');
                setActiveUser(null);
                setAudience(audiences[0].id);
                setError('');
                setNotice('');
              }}
            >
              <Megaphone size={14} />
            </button>
          )}
        </div>

        <div className="msg-list">
          {!conversations.length && (
            <div className="msg-empty">
              <MessageSquare size={26} />
              <span>No conversations yet. Start one with “New message”.</span>
            </div>
          )}

          {conversations.map(item => (
            <button
              type="button"
              key={item.user.id}
              className={`msg-row ${activeId === item.user.id ? 'active' : ''}`}
              onClick={() => open(item.user)}
            >
              <div className="msg-row-inner">
                <Avatar src={item.user.avatar} name={item.user.name} size={42} alt="" />

                <div className="msg-row-text">
                  <div className="msg-row-top">
                    <b>{item.user.name}</b>
                    {item.unread > 0 && <span className="msg-dot">{item.unread}</span>}
                  </div>
                  <span className="msg-role">
                    {ROLE_LABELS[item.user.role] || 'Account'}
                    {item.user.role === 'player' && item.user.label ? ` - ${item.user.label}` : ''}
                  </span>
                  <small>
                    {item.lastMessage.fromMe ? 'You: ' : ''}
                    {item.lastMessage.subject ? `${item.lastMessage.subject} - ` : ''}
                    {item.lastMessage.body}
                  </small>
                  <small>{timeLabel(item.lastMessage.createdAt)}</small>
                </div>
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* ---------- main pane ---------- */}
      <section className="msg-main">
        {error && (
          <div className="msg-alert error">
            <AlertCircle size={15} /> {error}
          </div>
        )}
        {notice && (
          <div className="msg-alert ok">
            <Check size={15} /> {notice}
          </div>
        )}

        {mode === 'new' && (
          <div className="msg-panel">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="msg-btn ghost msg-back" onClick={() => setMode('thread')}>
                <ArrowLeft size={14} />
              </button>
              <h4>Who do you want to message?</h4>
            </div>

            <div className="msg-search">
              <Search size={15} />
              <input
                autoFocus
                placeholder="Search by name..."
                value={search}
                maxLength={60}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            {contacts.map(contact => (
              <button type="button" key={contact.id} className="msg-contact" onClick={() => open(contact)}>
                <Avatar src={contact.avatar} name={contact.name} size={40} alt="" />
                <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                  <b>{contact.name}</b>
                  <span className="msg-role">
                    {ROLE_LABELS[contact.role]} {contact.label && contact.role !== 'club' ? `- ${contact.label}` : ''}
                    {contact.subtitle ? ` - ${contact.subtitle}` : ''}
                  </span>
                </span>
              </button>
            ))}

            {!contacts.length && <div className="msg-empty">No matching people you can message.</div>}
          </div>
        )}

        {mode === 'broadcast' && (
          <form className="msg-panel" onSubmit={sendBroadcast}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="msg-btn ghost msg-back" onClick={() => setMode('thread')}>
                <ArrowLeft size={14} />
              </button>
              <h4>Send to a group</h4>
            </div>

            <select value={audience} onChange={e => setAudience(e.target.value)}>
              {audiences.map(item => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>

            <input placeholder="Subject (optional)" maxLength={120} value={subject} onChange={e => setSubject(e.target.value)} />
            <textarea placeholder="Write your announcement..." maxLength={2000} value={body} onChange={e => setBody(e.target.value)} required />

            <div className="msg-composer-actions">
              <span className="msg-count">{body.length}/2000</span>
              <button className="msg-btn" disabled={sending || !body.trim()}>
                <Megaphone size={14} /> {sending ? 'Sending...' : 'Send to group'}
              </button>
            </div>
          </form>
        )}

        {mode === 'thread' && !activeUser && (
          <div className="msg-empty" style={{ flex: 1 }}>
            <MessageSquare size={34} />
            <b>Select a conversation</b>
            <span>or start a new message to reach another dashboard.</span>
          </div>
        )}

        {mode === 'thread' && activeUser && (
          <>
            <div className="msg-main-head">
              <button type="button" className="msg-btn ghost msg-back" onClick={() => setActiveUser(null)}>
                <ArrowLeft size={14} />
              </button>
              <Avatar src={activeUser.avatar} name={activeUser.name} size={42} alt="" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h4>{activeUser.name}</h4>
                <span className="msg-role">
                  {ROLE_LABELS[activeUser.role]} {activeUser.label && activeUser.role !== 'club' ? `- ${activeUser.label}` : ''}
                  {activeUser.subtitle ? ` - ${activeUser.subtitle}` : ''}
                </span>
              </div>
              {thread.length > 0 && (
                <button type="button" className="msg-btn ghost" title="Remove conversation" onClick={removeConversation}>
                  <Trash2 size={14} />
                </button>
              )}
            </div>

            <div className="msg-thread">
              {!thread.length && <div className="msg-empty">No messages yet. Say hello below.</div>}

              {thread.map(item => (
                <div key={item.id} className={`msg-bubble ${item.fromMe ? 'mine' : ''}`}>
                  {item.subject && <span className="subj">{item.subject}</span>}
                  {item.body}
                  <small>
                    {timeLabel(item.createdAt)}
                    {item.broadcast ? ' - group message' : ''}
                    {item.fromMe && item.readAt ? ' - seen' : ''}
                  </small>
                </div>
              ))}

              <div ref={threadEnd} />
            </div>

            <form className="msg-composer" onSubmit={send}>
              {!thread.length && (
                <input placeholder="Subject (optional)" maxLength={120} value={subject} onChange={e => setSubject(e.target.value)} />
              )}

              <textarea
                placeholder="Write a message..."
                maxLength={2000}
                value={body}
                onChange={e => setBody(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(e);
                }}
              />

              <div className="msg-composer-actions">
                <span className="msg-count">{body.length}/2000 - Ctrl+Enter to send</span>
                <button className="msg-btn" disabled={sending || !body.trim()}>
                  <Send size={14} /> {sending ? 'Sending...' : 'Send'}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
