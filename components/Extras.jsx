'use client';
import { useState } from 'react';
import { COLORS } from '../lib/scene';
 
export function Shout({ shout }) {
  return shout && <div key={shout.key} className="shout" role="status">{shout.text}</div>;
}
 
export function Rail({ ids }) {
  return (
    <aside className="return" aria-label="Potted balls">
      {ids.map((id) => (
        <span key={id} className="drop" style={{ background: id > 8 ? `linear-gradient(#fff 22%,${COLORS[id - 8]} 22% 78%,#fff 78%)` : COLORS[id] }}>
          <i>{id}</i>
        </span>
      ))}
    </aside>
  );
}
 
const QUICK = ['Nice shot 😏', 'Chale, relax 😂', 'Now we talking 🔥', 'So close!', 'Your turn oo', 'Rematch?'];
 
export function Chat({ messages, seat, onSend }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const send = async (value) => {
    if (!value.trim()) return;
    setOpen(false);
    setText('');
    if (!(await onSend(value.trim()))) setText(value);
  };
  return (
    <section className="chat">
      <ul aria-live="polite">
        {messages.slice(-2).map((m) => (
          <li key={m.id} className={m.seat === seat ? 'mine' : ''}>{m.text}</li>
        ))}
      </ul>
      {open && (
        <div className="panel">
          {QUICK.map((q) => <button key={q} onClick={() => send(q)}>{q}</button>)}
          <form onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder="Say something…" aria-label="Message" />
            <button>Send</button>
          </form>
        </div>
      )}
      <div className="emotes">
        {['😂', '🔥', '👏', '😬'].map((e) => <button key={e} onClick={() => send(e)}>{e}</button>)}
        <button aria-expanded={open} onClick={() => setOpen(!open)}>💬 Chat</button>
      </div>
    </section>
  );
}
 