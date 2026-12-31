'use client';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { R, W, H, DT, newGame, strike, step, finish, fits, left } from '../lib/sim';
import { createScene, COLORS } from '../lib/scene';
import { Shout, Rail, Chat } from './Extras';
import { botShot } from '../lib/bot';
import { addCoins, getCoins, record, read } from '../lib/coins';
 
export default function PoolGame({ gameId, mode = 'local', level = 1 }) {
  const vsBot = !gameId && (mode === 'bot' || mode === 'cup');
  const [over, setOver] = useState(null);
  const [shout, setShout] = useState(null);
  const [chat, setChat] = useState([]);
  const sendRef = useRef(null);
  const potOrder = useRef([]);
  const [coins, setCoins] = useState(null);
  const [asking, setAsking] = useState(false);
  const [accepted, setAccepted] = useState(false);
  useEffect(() => {
    setCoins(getCoins());
    if (gameId && !sessionStorage.getItem('pool-' + gameId) && !sessionStorage.getItem('host-' + gameId)) setAsking(true);
  }, [gameId]);
  const [net, setNet] = useState({ seat: null, joined: 0, error: '' });
  const mount = useRef(null);
  const [round, setRound] = useState(0);
  const [, redraw] = useState(0);
  const [power, setPower] = useState(0);
  const game = useRef(null);
  if (!game.current) game.current = newGame();
 
  useEffect(() => {
    const s = (game.current = newGame());
    redraw((n) => n + 1);
    setOver(null);
    setShout(null);
    potOrder.current = [];
    const cupRound = mode === 'cup' ? Number(sessionStorage.getItem('cup')) : 0;
    if (mode === 'cup' && !cupRound) { location.href = '/'; return; }
    const skill = cupRound || level;
    let plan = null, streak = 0;
    const el = mount.current;
    const view = createScene(el);
    const observer = new ResizeObserver(view.resize);
    observer.observe(el);
    for (const m of view.balls) m.rotation.set(-Math.PI / 2, -Math.PI / 2, 0);
 
    let version = 0, seat = null, token = null, joined = 0, busy = false, result = null, alive = true, timer;
    const canShoot = () => !shot && !busy && s.winner === null && !(vsBot && s.turn === 1) && (!gameId || (joined === 2 && seat === s.turn));
    const receive = (data) => {
      if (!alive) return;
      if (data.error) { setNet((n) => ({ ...n, error: data.error })); return; }
      if (data.token) { token = data.token; seat = data.seat; sessionStorage.setItem('pool-' + gameId, token); }
      joined = data.joined;
      if (data.chat) setChat(data.chat);
      setNet({ seat, joined, error: '' });
      if (shot || data.version < version) return;
      if (data.version === version + 1 && data.last) { // replay the other side's shot
        s.balls = structuredClone(data.last.before);
        shot = strike(s, data.last.angle, data.last.power);
        angle = data.last.angle;
        result = data.state;
      } else if (data.version > version || !drag) {
        Object.assign(s, data.state);
      }
      version = data.version;
      redraw((n) => n + 1);
    };
    const call = (body) => fetch('/api/games/' + gameId, body && { method: 'POST', body: JSON.stringify(body) })
      .then((r) => r.json())
      .catch(() => ({ error: 'Connection lost. Retrying…' }));
    sendRef.current = async (text) => {
      const data = await call({ token, text });
      if (data.chat) setChat(data.chat);
      return !data.error;
    };
    const poll = async () => {
      const data = await call(token ? null : { token: sessionStorage.getItem('pool-' + gameId) });
      if (data.chat) setChat(data.chat);
      if (!busy && !(s.hand && seat === s.turn && data.version === version && data.joined === joined)) receive(data);
      if (alive) timer = setTimeout(poll, 1000);
    };
    let shot = null, drag = null, angle = 0, pull = 0, audio, lastSound = 0;
    const sound = (freq, strength) => {
      const t = audio?.currentTime;
      if (!audio || read('mute', false) || strength < 0.05 || t - lastSound < 0.02) return;
      lastSound = t;
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(Math.min(0.3, strength * 0.3), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain).connect(audio.destination);
      osc.start(); osc.stop(t + 0.06);
    };
 
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
    const point = (e) => {
      const b = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), view.camera);
      return ray.ray.intersectPlane(plane, new THREE.Vector3());
    };
    el.onpointerdown = (e) => {
      if (!canShoot()) return;
      audio ||= new AudioContext();
      el.setPointerCapture(e.pointerId);
      const p = point(e), c = s.balls[0];
      drag = { start: p, move: s.hand && Math.hypot(p.x - c.x, p.z - c.y) < R * 2.5 };
    };
    el.onpointermove = (e) => {
      if (!drag) return;
      const p = point(e);
      if (drag.move) {
        if (fits(s, p.x, p.z)) Object.assign(s.balls[0], { x: p.x, y: p.z });
        return;
      }
      const dx = drag.start.x - p.x, dz = drag.start.z - p.z;
      pull = Math.min(1, Math.hypot(dx, dz) / 60);
      if (pull > 0.03) angle = Math.atan2(dz, dx);
      setPower(pull);
    };
    el.onpointerup = () => {
      if (drag && !drag.move && pull > 0.05) {
        sound(300, pull);
        if (gameId) {
          busy = true;
          const c = s.balls[0];
          call({ token, shot: { angle, power: pull, x: c.x, y: c.y } }).then((data) => { busy = false; receive(data); });
        } else shot = strike(s, angle, pull);
      }
      drag = null; pull = 0; setPower(0);
    };
    el.onpointercancel = () => { drag = null; pull = 0; setPower(0); };
 
    const axis = new THREE.Vector3();
    const bar = (mesh, x, z, a, length) => {
      mesh.position.set(x + (Math.cos(a) * length) / 2, R, z + (Math.sin(a) * length) / 2);
      mesh.rotation.y = -a; mesh.scale.x = length;
    };
    function aim() {
      const c = s.balls[0], dx = Math.cos(angle), dz = Math.sin(angle);
      let dist = Math.min(
        dx ? (Math.sign(dx) * (W / 2 - R) - c.x) / dx : Infinity,
        dz ? (Math.sign(dz) * (H / 2 - R) - c.y) / dz : Infinity
      );
      let target = null;
      for (const b of s.balls) {
        if (!b.id || b.out) continue;
        const along = (b.x - c.x) * dx + (b.y - c.y) * dz;
        const off = Math.abs((b.x - c.x) * dz - (b.y - c.y) * dx);
        if (along <= 0 || off >= 2 * R) continue;
        const d = along - Math.sqrt(4 * R * R - off * off);
        if (d < dist) { dist = d; target = b; }
      }
      const gx = c.x + dx * dist, gz = c.y + dz * dist;
      bar(view.line, c.x, c.y, angle, dist);
      view.ghost.position.set(gx, R, gz);
      view.next.visible = !!target;
      if (target) bar(view.next, target.x, target.y, Math.atan2(target.y - gz, target.x - gx), 18);
      const back = R + 1 + pull * 22;
      view.cue.position.set(c.x - dx * back, R + 1, c.y - dz * back);
      view.cue.rotation.y = -angle;
    }
 
    const pay = (n) => { addCoins(n); setCoins(getCoins()); };
    const jingle = (notes) => notes.forEach((f, i) => setTimeout(() => sound(f, 1), i * 140));
    function reward(shooter, sunk) {
      if (mode === 'local' && !gameId) { if (s.winner !== null) setOver({ title: s.msg }); return; }
      const me = gameId ? seat : 0;
      if (vsBot && shooter === 1 && s.turn === 1 && s.winner === null) s.msg = 'Computer potted, so it shoots again';
      let bonus = 0;
      if (shooter === me) {
        streak = sunk && s.turn === me ? streak + 1 : 0;
        if (streak > 1) { bonus = 5 * streak; pay(bonus); jingle([660, 880]); s.msg = `🔥 Combo x${streak}! +${bonus} coins`; }
      }
      if (s.winner === null) return;
      const won = s.winner === me, draw = s.winner < 0;
      let prize = draw ? 20 : won ? (gameId ? 100 : 30 * skill) : 5, next = 'Play again';
      if (cupRound) {
        if (won && cupRound < 3) { sessionStorage.setItem('cup', cupRound + 1); next = 'Next round'; }
        else if (draw) next = 'Replay round';
        else { sessionStorage.removeItem('cup'); next = null; if (won) prize += 300; }
      }
      pay(prize);
      record(won ? 'wins' : draw ? 'draws' : 'losses');
      jingle(won ? [523, 659, 784, 1046] : draw ? [440, 440] : [392, 330, 262]);
      setOver({ title: draw ? 'DRAW 🤝' : won ? (cupRound === 3 ? 'CHAMPION 🏆' : 'YOU WIN 🎉') : 'YOU LOSE 😬', prize, next: gameId ? null : next });
    }
 
    let frame, last = performance.now(), saved = 0, dropped = 0;
    function loop(now) {
      saved += Math.min(0.05, (now - last) / 1000) * 1.15; // game speed
      last = now;
      while (saved >= DT) {
        saved -= DT;
        if (shot && !step(s.balls, shot, sound)) {
          const had = !!s.groups, shooter = s.turn, sunk = shot.potted.filter((id) => id).length;
          if (result) { Object.assign(s, result); result = null; } else finish(s, shot);
          reward(shooter, sunk);
          const pick = (...list) => list[Math.floor(Math.random() * list.length)];
          const words = s.winner !== null ? null
            : s.hand ? (shot.potted.includes(0) ? pick('SCRATCH! 😂', 'CHALE, SCRATCH!') : pick('FOUL!', 'EII, FOUL!'))
            : !had && s.groups ? (s.groups[shooter] ? 'STRIPES! NOW WE TALKING' : 'SOLIDS! NOW WE TALKING')
            : s.turn === shooter && sunk ? (sunk > 1 ? pick('DOUBLE TROUBLE 🔥', 'TOO SWEET!') : pick('NOW WE TALKING!', 'CLEAN! 😏', 'SHARP SHARP!', 'SHOOT AGAIN!'))
            : !sunk ? pick('UNLUCKY 😬', 'SO CLOSE!', null, null) : null;
          if (words) setShout({ text: words, key: Date.now() });
          shot = null; redraw((n) => n + 1);
        }
      }
      for (const b of s.balls) {
        const m = view.balls[b.id];
        const dx = b.x - m.position.x, dz = b.y - m.position.z, d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 10) m.rotateOnWorldAxis(axis.set(dz, 0, -dx).normalize(), d / R);
        m.position.set(b.x, R, b.y);
        m.visible = !b.out;
      }
      if (shot && shot.potted.length !== dropped) { dropped = shot.potted.length; redraw((n) => n + 1); }
      // Computer's turn: think, swing the cue into line, draw it back, then strike.
      if (vsBot && s.turn === 1 && !shot && s.winner === null) {
        plan ||= { start: now, from: angle, move: null };
        const age = now - plan.start;
        if (!plan.move && age > 300) { plan.move = botShot(s, skill); plan.start = now - 300; }
        else if (plan.move) {
          const turnBy = Math.atan2(Math.sin(plan.move.angle - plan.from), Math.cos(plan.move.angle - plan.from));
          angle = plan.from + turnBy * Math.min(1, (age - 300) / 900);
          pull = plan.move.power * Math.min(1, Math.max(0, (age - 1400) / 700));
          if (age > 2400) { shot = strike(s, plan.move.angle, plan.move.power); sound(300, plan.move.power); plan = null; pull = 0; }
        }
      }
      const idle = canShoot();
      const aiming = idle || !!plan?.move;
      view.cue.visible = view.line.visible = view.ghost.visible = aiming;
      view.next.visible = false;
      if (aiming) aim();
      view.renderer.render(view.scene, view.camera);
      frame = requestAnimationFrame(loop);
    }
    frame = requestAnimationFrame(loop);
    if (gameId && (accepted || sessionStorage.getItem('pool-' + gameId) || sessionStorage.getItem('host-' + gameId))) poll();
 
    return () => {
      alive = false;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      observer.disconnect();
      audio?.close();
      view.renderer.dispose();
      view.renderer.domElement.remove();
    };
  }, [round, gameId, mode, level, accepted]);
 
  const invite = async () => {
    try { await navigator.clipboard.writeText(location.href); alert('Link copied. Send it to your friend.'); }
    catch { prompt('Copy this link:', location.href); }
  };
  const online = async () => {
    const { id } = await (await fetch('/api/games', { method: 'POST' })).json();
    location.href = '/game/' + id;
  };
 
  const s = game.current;
  const name = (p) => (vsBot ? (p ? 'Computer 🤖' : 'You') : `Player ${p + 1}`);
  potOrder.current = potOrder.current.filter((id) => s.balls[id].out);
  for (const b of s.balls) if (b.id && b.out && !potOrder.current.includes(b.id)) potOrder.current.push(b.id);
  return (
    <main>
      <header>
        {[0, 1].map((p) => {
          const potted = s.groups ? s.balls.filter((b) => b.out && b.id && b.id !== 8 && (b.id > 8) === !!s.groups[p]) : [];
          return (
            <div key={p} className={`player ${s.turn === p ? 'on' : ''}`}>
              <b>{name(p)}{net.seat === p ? ' (you)' : ''} {s.groups ? (s.groups[p] ? '· Stripes' : '· Solids') : ''}{s.groups && !left(s, s.groups[p]) ? ' · 8-ball!' : ''}</b>
              <div className="tray">
                {Array.from({ length: 7 }, (_, i) => (
                  <span key={i} className="slot" style={potted[i] && { background: COLORS[potted[i].id % 8] }}>{potted[i]?.id}</span>
                ))}
              </div>
            </div>
          );
        })}
      </header>
      <div className="play">
        <div ref={mount} className="table" />
        <Rail ids={potOrder.current} />
        <Shout shout={shout} />
      </div>
      {gameId && net.joined === 2 && <Chat messages={chat} seat={net.seat} onSend={(t) => sendRef.current(t)} />}
      <footer>
        <span>🪙 {coins}</span>
        <a href="/" style={{ color: '#fff' }}>Home</a>
        <p role="status">{net.error || (gameId && net.joined < 2 ? 'Waiting for your friend to join…' : s.msg.replace(/Player ([12])('s)?/g, (_, n, own) => name(n - 1) === 'You' ? (own ? 'Your' : 'You') : name(n - 1) + (own || '')))}</p>
        <meter value={power} aria-label="Shot power" />
        {gameId ? <button onClick={invite}>Invite</button> : (
          <>
            <button onClick={online}>Play online</button>
            {mode !== 'cup' && <button onClick={() => setRound(round + 1)}>New rack</button>}
          </>
        )}
      </footer>
      {(over || asking) && (
        <div className="overlay">
          {asking ? (
            <>
              <h2>You’ve been challenged 🎱</h2>
              <button onClick={() => { setAsking(false); setAccepted(true); }}>Accept challenge</button>
            </>
          ) : (
            <>
              <h2>{over.title}</h2>
              {over.prize && <p>+{over.prize} coins</p>}
              {over.next && <button onClick={() => setRound(round + 1)}>{over.next}</button>}
            </>
          )}
          <a href="/">Home</a>
        </div>
      )}
    </main>
  );
}
 