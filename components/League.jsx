'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { read, write } from '../lib/coins';

const post = (id, body) =>
  fetch('/api/league' + (id ? '/' + id : ''), {
    method: 'POST',
    body: JSON.stringify(body),
  })
    .then((r) => r.json())
    .catch(() => ({ error: 'Connection problem. Try again.' }));

export default function League({ id, invite }) {
  const [names, setNames] = useState(['', '', '', '']);
  const [title, setTitle] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mine, setMine] = useState([]);

  const apply = (d) => {
    if (d.error) setError(d.error);
    else {
      setError('');
      setData(d);
    }
    return d;
  };

  const load = () =>
    post(id, { action: 'view', token: read('league-' + id, null) }).then(apply);

  useEffect(() => {
    if (!id) return setMine(read('leagues', []));
    if (invite && !read('league-' + id, null)) {
      post(id, { action: 'peek', key: invite }).then(apply);
      return;
    }
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [id, invite]);

  const remember = (leagueId, token, name) => {
    write('league-' + leagueId, token);
    write('leagues', [
      { id: leagueId, name },
      ...read('leagues', []).filter((l) => l.id !== leagueId),
    ]);
  };

  const removeSaved = (leagueId, e) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (!confirm('Delete this league from your list?')) return;
    write('leagues', read('leagues', []).filter((l) => l.id !== leagueId));
    try { localStorage.removeItem('league-' + leagueId); } catch {}
    setMine(read('leagues', []));
  };

  const deleteCurrent = async () => {
    if (!confirm('Delete this league permanently for everyone?')) return;
    await post(id, { action: 'delete', token: read('league-' + id, null) });
    removeSaved(id);
    location.href = '/league';
  };

  const create = async () => {
    const d = await post(null, { name: title, names });
    if (d.error) return setError(d.error);
    remember(d.id, d.token, title || 'Campus League');
    location.href = '/league/' + d.id;
  };

  const claim = async () => {
    const d = await post(id, { action: 'claim', key: invite });
    if (d.error) return setError(d.error);
    remember(id, d.token, d.name);
    location.href = '/league/' + id;
  };

  const play = async (index) => {
    const d = await post(id, { action: 'play', index, token: read('league-' + id, null) });
    if (d.error) return setError(d.error);
    sessionStorage.setItem('pool-' + d.game, d.seatToken);
    location.href = '/game/' + d.game;
  };

  const share = (text) =>
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');

  if (!id) {
    return (
      <article className="doc league">
        <Link href="/">← Home</Link>
        <h1>New league 🏆</h1>
        <input
          placeholder="League name"
          maxLength={30}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <label>
          Players
          <select
            value={names.length}
            onChange={(e) =>
              setNames(Array.from({ length: Number(e.target.value) }, (_, i) => names[i] || ''))
            }
          >
            {[3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <p>
          {names.length * (names.length - 1)} matches (2 rounds — home & away). Everyone plays
          everyone twice!
        </p>
        {names.map((n, i) => (
          <input
            key={i}
            maxLength={16}
            placeholder={i ? `Friend ${i} nickname` : 'Your nickname'}
            value={n}
            onChange={(e) =>
              setNames(names.map((x, j) => (j === i ? e.target.value : x)))
            }
          />
        ))}
        <button onClick={create}>Create league</button>
        <p role="alert">{error}</p>

        {mine.map((l) => (
          <p key={l.id} className="row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Link href={'/league/' + l.id}>{l.name} →</Link>
            <button
              onClick={(e) => removeSaved(l.id, e)}
              style={{ background: '#555', padding: '6px 10px', fontSize: 12 }}
            >
              Delete
            </button>
          </p>
        ))}
      </article>
    );
  }

  if (data?.invitee) {
    return (
      <article className="doc league">
        <h1>{data.name}</h1>
        <button onClick={claim}>Join as {data.invitee}</button>
        <p>Only tap if this is you. The link works once.</p>
        <p role="alert">{error}</p>
      </article>
    );
  }

  if (!data)
    return (
      <article className="doc league">
        <Link href="/">← Home</Link>
        <p>{error || 'Loading…'}</p>
      </article>
    );

  const who = (i) => data.players[i].name;
  const done = data.done || data.fixtures.every((f) => f.winner !== null);
  const half = Math.ceil(data.fixtures.length / 2);

  const renderFixture = (f, i) => (
    <p key={i} className="row">
      <span>
        {who(f.a)} vs {who(f.b)}
        {f.winner !== null ? ` · ${who(f.winner)} won` : ''}
      </span>
      {!done && f.winner === null && (f.a === data.me || f.b === data.me) && (
        <button onClick={() => play(i)}>{f.started ? 'Continue' : 'Play'}</button>
      )}
    </p>
  );

  return (
    <article className="doc league">
      <Link href="/">← Home</Link>
      <h1>{data.name}</h1>

      {done ? (
        <section className="league-done">
          <h2>🏆 League Complete — Champion: {data.table[0].name}</h2>
          <p>Every match in both rounds has been played. This league is now closed.</p>
          <button
            onClick={() =>
              share(`${data.table[0].name} won ${data.name} on Campus Pool 🏆`)
            }
          >
            Share champion
          </button>
        </section>
      ) : (
        <>
          {!data.startedAt && (
            <p>Waiting for everyone to join. Matches open when the list is full.</p>
          )}
          {data.startedAt && (
            <p>Play by {new Date(data.deadline).toLocaleDateString()}.</p>
          )}
        </>
      )}

      <table>
        <thead>
          <tr>
            <th>Player</th>
            <th>P</th>
            <th>W</th>
            <th>L</th>
            <th>Pts</th>
          </tr>
        </thead>
        <tbody>
          {data.table.map((r) => (
            <tr key={r.i} className={r.i === data.me ? 'me' : ''}>
              <td>{r.name}</td>
              <td>{r.played}</td>
              <td>{r.won}</td>
              <td>{r.lost}</td>
              <td>{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Players</h2>
      {data.players.map((p, i) => (
        <p key={i} className="row">
          <span>
            {p.joined ? '✅' : '⏳'} {p.name}
            {p.resetAt
              ? ` (link reset ${new Date(p.resetAt).toLocaleDateString()})`
              : ''}
          </span>
          {!done && p.invite && (
            <button
              onClick={() =>
                share(
                  `${p.name}, join ${data.name}. Your personal link, don't forward it: ${location.origin}/league/${data.id}?invite=${p.invite}`
                )
              }
            >
              Send link
            </button>
          )}
          {!done && data.me === 0 && i > 0 && p.joined && (
            <button
              onClick={() =>
                confirm(`Reset ${p.name}'s link?`) &&
                post(id, {
                  action: 'reset',
                  index: i,
                  token: read('league-' + id, null),
                }).then(apply)
              }
            >
              Reset
            </button>
          )}
        </p>
      ))}

      {data.startedAt && (
        <>
          <h2>Round 1</h2>
          {data.fixtures.slice(0, half).map((f, j) => renderFixture(f, j))}
          <h2>Round 2</h2>
          {data.fixtures.slice(half).map((f, j) => renderFixture(f, j + half))}
        </>
      )}

      <p style={{ marginTop: 24 }}>
        <button
          onClick={deleteCurrent}
          style={{ background: '#444', padding: '8px 14px', fontSize: 13 }}
        >
          🗑️ Delete league
        </button>
      </p>

      <p role="alert">{error}</p>
    </article>
  );
}