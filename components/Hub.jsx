'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { addCoins, getCoins, getStats, rank, dailyReward, claimDaily, read, write } from '../lib/coins';
import { TABLES, CUES } from '../lib/tables';

const BOXES = [{ name: 'Hourly box', hours: 1, coins: 20 }, { name: 'Big box', hours: 4, coins: 100 }];
const MISSIONS = [{ id: 'w1', text: 'Win 1 game', wins: 1, coins: 50 }, { id: 'w5', text: 'Win 5 games', wins: 5, coins: 250 }];

export default function Hub({ friend, busy, error }) {
  const [view, setView] = useState('home');
  const [now, setNow] = useState(0);
  const [toast, setToast] = useState('');
  const [match, setMatch] = useState(null);
  const refresh = () => setNow(Date.now());
  useEffect(() => { refresh(); const t = setInterval(refresh, 1000); if (dailyReward().ready) setView('daily'); return () => clearInterval(t); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2200); return () => clearTimeout(t); }, [toast]);

  // Searching, then the VS screen, then pay the entry and start.
  useEffect(() => {
    if (!match) return;
    const t = setTimeout(() => {
      if (match.phase === 'search') return setMatch({ ...match, phase: 'vs' });
      addCoins(-TABLES[match.i].entry);
      sessionStorage.setItem('stake', match.i);
      location.href = `/play?mode=table&t=${match.i}`;
    }, match.phase === 'search' ? 1500 : 2200);
    return () => clearTimeout(t);
  }, [match]);

  if (!now) return null;
  const coins = getCoins(), stats = getStats(), name = read('name', '') || 'Player';
  const owned = read('cues', [0]), cue = read('cue', 0), claimed = read('missions', []), boxes = read('boxes', {});
  const win = (amount, text) => { addCoins(amount); setToast(`🏅 ${text} +${amount} coins`); refresh(); };
  const play = (i) => (getCoins() < TABLES[i].entry ? setToast(`You need ${TABLES[i].entry} coins`) : setMatch({ i, phase: 'search' }));

  return (
    <div className="hub">
      <div className="top">
        <span className="me">🎱</span>
        <div>
          <input aria-label="Username" placeholder="Player" maxLength={16} value={read('name', '')} onChange={(e) => { write('name', e.target.value); refresh(); }} />
          <small>Level {1 + Math.floor(stats.wins / 3)} · {rank(stats.wins)}</small>
        </div>
        <button className="chip gold" onClick={() => setView('daily')}>🪙 {coins.toLocaleString()} ＋</button>
        <span className="chip">💎 5</span>
      </div>

      {view === 'home' && (
        <>
          <h1>CAMPUS <span>POOL</span></h1>
          <nav className="arc">
            <Link className="orb o1" href="/play?mode=bot&level=1" style={{ '--c': '#1d4ed8' }}><i>2</i><b>vs Computer</b></Link>
            <button className="orb o2" onClick={friend} disabled={busy} style={{ '--c': '#d62828' }}><i>3</i><b>{busy ? 'Setting up…' : 'Friends'}</b></button>
            <button className="orb o3" onClick={() => setView('tables')} style={{ '--c': '#0b0b0f' }}><i>8</i><b>Play 1 on 1</b></button>
            <button className="orb o4" onClick={() => setView('cues')} style={{ '--c': '#15803d' }}><i>6</i><b>Shop &amp; Cues</b></button>
            <button className="orb o5" onClick={() => setView('board')} style={{ '--c': '#f2b705' }}><i>1</i><b>Leaders</b></button>
          </nav>
          <button className="chip" aria-pressed={read('timer', false)} onClick={() => { write('timer', !read('timer', false)); refresh(); }}>
            ⏱️ 30s turn timer: {read('timer', false) ? 'ON' : 'OFF'}
          </button>
          <Link className="go blue" href="/league">🏆 League<small>You and your friends, one table</small></Link>
          <div className="boxes">
            {BOXES.map((b) => {
              const wait = Math.max(0, (boxes[b.name] || 0) + b.hours * 36e5 - now);
              return (
                <button key={b.name} disabled={wait > 0} onClick={() => { write('boxes', { ...boxes, [b.name]: Date.now() }); win(b.coins, b.name); }}>
                  🎁 {b.name}
                  <small>{wait ? new Date(wait).toISOString().slice(11, 19) : `Open: ${b.coins}`}</small>
                </button>
              );
            })}
          </div>
          <Link className="race-link" href="/race">🏎️ Campus Race</Link>
        </>
      )}

      {view === 'tables' && (
        <div className="scroll">
          {TABLES.map((t, i) => (
            <button key={t.name} className={`card t${i}`} onClick={() => play(i)}>
              <b>{t.name}</b>
              <span>Entry 🪙 {t.entry.toLocaleString()}</span>
              <strong>Win 🪙 {t.prize.toLocaleString()}</strong>
              <small>Call the 8-ball pocket</small>
            </button>
          ))}
        </div>
      )}

      {view === 'cues' && (
        <div className="scroll">
          {CUES.map((c, i) => (
            <button key={c.name} className="card" onClick={() => {
              if (!owned.includes(i)) {
                if (coins < c.price) return setToast('Not enough coins');
                addCoins(-c.price); write('cues', [...owned, i]); setToast(`${c.name} unlocked!`);
              }
              write('cue', i); refresh();
            }}>
              <i className="stick" style={{ background: c.color }} />
              <b>{c.name}</b>
              <span>{cue === i ? '✅ In use' : owned.includes(i) ? 'Use' : `🪙 ${c.price}`}</span>
            </button>
          ))}
        </div>
      )}

      {view === 'board' && (
        <ol className="list">
          <li><small>Sample data until student accounts exist</small></li>
          {[['Akosua', 41], ['Kwame', 33], ['Esi', 20], [`${name} (you)`, stats.wins]].sort((a, b) => b[1] - a[1]).map(([n, w]) => <li key={n}>{n}<b>{w} wins</b></li>)}
        </ol>
      )}

      {view === 'missions' && (
        <ul className="list">
          {MISSIONS.map((m) => (
            <li key={m.id}>
              {m.text} ({Math.min(stats.wins, m.wins)}/{m.wins})
              <button disabled={stats.wins < m.wins || claimed.includes(m.id)} onClick={() => { write('missions', [...claimed, m.id]); win(m.coins, m.text); }}>
                {claimed.includes(m.id) ? 'Done' : `🪙 ${m.coins}`}
              </button>
            </li>
          ))}
        </ul>
      )}

      {view === 'daily' && (
        <div className="popup">
          <h2>Daily reward</h2>
          <p>Day {dailyReward().days}</p>
          <button className="go green" disabled={!dailyReward().ready} onClick={() => { const r = dailyReward(); claimDaily(); setToast(`🏅 Daily reward +${r.amount} coins`); setView('home'); }}>
            {dailyReward().ready ? `Claim ${dailyReward().amount}` : 'Come back tomorrow'}
          </button>
          <button className="chip" onClick={() => setView('home')}>Close</button>
        </div>
      )}

      <nav className="dock">
        {[['home', '🏠', 'Lobby'], ['cues', '🎱', 'Shop & Cues'], ['board', '🏆', 'Leaders'], ['daily', '🎁', 'Daily'], ['missions', '🎯', 'Missions']].map(([id, icon, label]) => (
          <button key={id} aria-current={view === id} onClick={() => setView(id)}>{icon}<small>{label}</small></button>
        ))}
      </nav>
      <p className="foot">{error} <Link href="/rules">Rules</Link> · Made by Simon · Coins have no cash value</p>
      {toast && <div className="toast" role="status">{toast}</div>}
      {match && (
        <div className="overlay vs">
          {match.phase === 'search' ? (
            <><div className="spinner" /><h2>Finding a rival…</h2><button className="chip" onClick={() => setMatch(null)}>Cancel</button></>
          ) : (
            <>
              <div className="pair"><div><i>🎱</i><b>{name}</b></div><h2>VS</h2><div><i>🤖</i><b>{TABLES[match.i].rival}</b></div></div>
              <div className="pot">🪙 {TABLES[match.i].prize.toLocaleString()}<em>🪙</em><em>🪙</em></div>
            </>
          )}
        </div>
      )}
    </div>
  );
}