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
 
export function Chat({ messages, seat, onSend }) {
  const [text, setText] = useState('');
  const send = async (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText('');
    if (!(await onSend(value))) setText(value);
  };
  return (
    <section className="chat">
      <ul aria-live="polite">
        {messages.slice(-3).map((m) => (
          <li key={m.id}><b>{m.seat === seat ? 'You' : 'Friend'}:</b> {m.text}</li>
        ))}
      </ul>
      <form onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder="Say something…" aria-label="Message" />
        <button>Send</button>
      </form>
    </section>
  );
}
 