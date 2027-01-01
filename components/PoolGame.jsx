'use client';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createClient } from '@supabase/supabase-js';
import { R, W, H, DT, newGame, strike, step, finish, fits, left, POCKETS, skipTurn, turnLimit } from '../lib/sim';
import { createScene, COLORS } from '../lib/scene';
import { Shout, Rail, Chat } from './Extras';
import { TABLES } from '../lib/tables';
import { botShot } from '../lib/bot';
import { addCoins, getCoins, record, read, getStats } from '../lib/coins';

function Clock({ stopped }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (stopped) return;
    const t = setInterval(() => setSecs((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [stopped]);
  return <time>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</time>;
}

export default function PoolGame({ gameId, mode = 'local', level = 1, stake = 0 }) {
  const vsBot = !gameId && (mode === 'bot' || mode === 'cup' || mode === 'table');
  const [over, setOver] = useState(null);
  const [shout, setShout] = useState(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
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
  const [clock, setClock] = useState({ left: 30, total: 30 });
  const [locked, setLocked] = useState(false);
  const [lockHint, setLockHint] = useState(false);
  const lockHintTimer = useRef(null);
  const [wrongAim, setWrongAim] = useState('');
  const wrongTimer = useRef(null);
  const [hint, setHint] = useState(true);
  const powerRef = useRef(null);
  const [spin, setSpin] = useState({ x: 0, y: 0 });
  const [spinOpen, setSpinOpen] = useState(false);
  const spinRef = useRef({ x: 0, y: 0 });
  const nudge = useRef(() => {});
  const wheel = useRef(null);
  const game = useRef(null);
  if (!game.current) game.current = newGame();

  useEffect(() => {
    const s = (game.current = newGame(mode === 'cup' ? 'arcade' : mode === 'table' ? 'classic' : read('rules', 'classic')));
    redraw((n) => n + 1);
    setOver(null);
    setShout(null);
    potOrder.current = [];
    const cupRound = mode === 'cup' ? Number(sessionStorage.getItem('cup')) : 0;
    if (mode === 'cup' && !cupRound) { location.href = '/'; return; }
    const table = mode === 'table' ? TABLES[stake] || TABLES[0] : null;
    if (table && sessionStorage.getItem('stake') === null) { location.href = '/'; return; } // entry not paid
    const skill = table ? table.level : cupRound || level;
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
        shot = strike(s, data.last.angle, data.last.power, data.last.call, data.last.spin);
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
    let tellNow = () => {}, tickAt = 0;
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
    let call8 = null;
    const needCall = () => s.rules === 'classic' && !s.breaking && !!s.groups && !left(s, s.groups[s.turn]);
    const marker = new THREE.Mesh(new THREE.TorusGeometry(7, 0.9, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    marker.rotation.x = Math.PI / 2;
    view.scene.add(marker);
    el.onpointerdown = (e) => {
      if (canShoot() && needCall()) {
        const at = point(e), i = POCKETS.findIndex((p) => Math.hypot(at.x - p.x, at.z - p.y) < 11);
        if (i >= 0) { call8 = i; s.msg = 'Pocket called. Take your shot.'; redraw((n) => n + 1); return; }
      }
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
      if (drag && !drag.move && pull > 0.05 && needCall() && call8 === null) {
        s.msg = 'Tap a pocket to call the 8-ball first.';
        redraw((n) => n + 1);
      } else if (drag && !drag.move && pull > 0.05) {
        sound(300, pull);
        if (gameId) {
          busy = true;
          const c = s.balls[0];
          call({ token, shot: { angle, power: pull, x: c.x, y: c.y, call: call8, spin: spinRef.current } }).then((data) => { busy = false; receive(data); live?.send({ type: 'broadcast', event: 'moved', payload: {} }); });
        } else shot = strike(s, angle, pull, call8, spinRef.current);
      spinRef.current = { x: 0, y: 0 }; setSpin(spinRef.current);
      }
      drag = null; pull = 0; setPower(0);
    };
    el.onpointercancel = () => { drag = null; pull = 0; setPower(0); };

    // Live aim: cosmetic only. Shots are still checked and simulated by the server.
    const liveUrl = process.env.NEXT_PUBLIC_SUPABASE_URL, liveKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    let remote = null, sentAt = 0, sb = null, live = null;
    if (gameId && liveUrl && liveKey) {
      sb = createClient(liveUrl, liveKey);
      live = sb.channel('pool-' + gameId)
        .on('broadcast', { event: 'aim' }, ({ payload: a }) => {
          if (a.seat !== s.turn || a.seat === seat || ![a.angle, a.pull, a.x, a.y].every(Number.isFinite)) return;
          remote = a.active ? { ...a, at: performance.now() } : null;
        })
        .on('broadcast', { event: 'moved' }, () => call().then((data) => { if (!busy) receive(data); }))
        .subscribe();
      const tell = (force) => {
        if (seat === null || seat !== s.turn || (!force && performance.now() - sentAt < 70)) return;
        sentAt = performance.now();
        const c = s.balls[0];
        live.send({ type: 'broadcast', event: 'aim', payload: { seat, angle, pull, x: c.x, y: c.y, active: !!drag } });
      };
      tellNow = tell;
      for (const name of ['onpointerdown', 'onpointermove', 'onpointerup', 'onpointercancel']) {
        const handle = el[name];
        el[name] = (e) => {
          const was = !!drag;
          handle(e);
          if (drag || was) tell(name !== 'onpointermove');
        };
      }
    }

    // Aim first (drag on the table), then pull the power bar and release.
    let lock = false, pullStart = null, left_ = turnLimit(s), turnKey = '', reported = '', shownAt = 0;
    const meter = powerRef.current;

    const checkAim = () => {
      if (!s.groups || s.breaking || s.winner !== null) return '';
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
      const onEight = !left(s, s.groups[s.turn]);
      if (onEight) {
        return target && target.id === 8 ? '' : '⚠️ You are on the 8-ball! Aim at the 8-ball.';
      }
      if (!target) return '⚠️ Aiming at nothing — you will foul!';
      const mine = target.id !== 8 && ((target.id > 8) === !!s.groups[s.turn]);
      if (!mine) {
        const groupName = s.groups[s.turn] ? 'Stripes' : 'Solids';
        return `⚠️ Wrong ball! You're on ${groupName}.`;
      }
      return '';
    };

    const setLock = (v) => {
      lock = v;
      setLocked(v);
      clearTimeout(lockHintTimer.current);
      clearTimeout(wrongTimer.current);
      if (v) {
        setLockHint(true);
        lockHintTimer.current = setTimeout(() => setLockHint(false), 3000);
        const msg = checkAim();
        if (msg) {
          setWrongAim(msg);
          wrongTimer.current = setTimeout(() => setWrongAim(''), 3000);
        } else {
          setWrongAim('');
        }
      } else {
        setLockHint(false);
        setWrongAim('');
      }
    };
    const around = (p) => Math.atan2(p.z - s.balls[0].y, p.x - s.balls[0].x);
    const tableDown = el.onpointerdown, tableMove = el.onpointermove, tableUp = el.onpointerup;
    let aimDrag = null;
    el.onpointerdown = (e) => {
      tableDown(e); // keeps pocket calling and ball-in-hand
      if (!drag || drag.move) return;
      aimDrag = { last: around(drag.start), from: drag.start, moved: false };
    };
    el.onpointermove = (e) => {
      if (!drag) return;
      if (drag.move) return tableMove(e);
      if (!aimDrag) return;
      const p = point(e), a = around(p), d = Math.atan2(Math.sin(a - aimDrag.last), Math.cos(a - aimDrag.last));
      const speed = Math.hypot(p.x - aimDrag.from.x, p.z - aimDrag.from.z);
      if (!aimDrag.moved && speed < 1.5) return;
      angle += d * (speed < 2.5 ? 0.25 : speed < 6 ? 0.6 : 1); // slow drag = fine aim
      aimDrag = { last: a, from: p, moved: true };
      setLock(false);
    };
    el.onpointerup = (e) => {
      if (drag?.move) return tableUp(e);
      if (aimDrag && drag) {
        if (!aimDrag.moved) angle = around(point(e)); // a tap aims straight at that spot
        setLock(true);
      }
      drag = null; aimDrag = null;
    };
    el.onpointercancel = () => { drag = null; aimDrag = null; };
    const pullTo = (e) => { pull = Math.max(0, Math.min(1, (e.clientX - pullStart) / (meter.clientWidth * 0.8))); setPower(pull); };
    const release = (fire) => {
      if (pullStart === null) return;
      pullStart = null;
      if (fire && pull > 0.04 && canShoot()) shoot();
      pull = 0; setPower(0);
    };
    function shoot() {
      if (needCall() && call8 === null) {
        if (gameId) {
          s.msg = 'Tap a pocket to call the 8-ball first.';
          return redraw((n) => n + 1);
        }
        // Solo/bot: auto-call the pocket closest to the aim line so it never blocks the shot
        const c = s.balls[0], dx = Math.cos(angle), dz = Math.sin(angle);
        let best = 0, bestScore = -Infinity;
        POCKETS.forEach((p, i) => {
          const dist = Math.hypot(p.x - c.x, p.y - c.y);
          const dot = ((p.x - c.x) * dx + (p.y - c.y) * dz) / (dist || 1);
          const score = dot - dist * 0.002;
          if (score > bestScore) { bestScore = score; best = i; }
        });
        call8 = best;
      }
      sound(300, pull);
      setLock(false); setHint(false);
      if (gameId) {
        busy = true;
        const c = s.balls[0];
        call({ token, shot: { angle, power: pull, x: c.x, y: c.y, call: call8 } }).then((data) => { busy = false; receive(data); live?.send({ type: 'broadcast', event: 'moved', payload: {} }); });
      } else shot = strike(s, angle, pull, call8);
    }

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
      call8 = null;
      if (mode === 'local' && !gameId) { if (s.winner !== null) setOver({ won, draw, reason: s.reason, title: s.msg }); return; }
      const me = gameId ? seat : 0;
      if (vsBot && shooter === 1 && s.turn === 1 && s.winner === null) s.msg = 'Computer potted, so it shoots again';
      let bonus = 0;
      const classic = s.rules === 'classic';
      if (shooter === me && !classic) {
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
      if (table) { prize = won ? table.prize : draw ? table.entry : 0; sessionStorage.removeItem('stake'); }
      else if (classic) prize = 0; // classic is pure pool: no coins
      pay(prize);
      record(won ? 'wins' : draw ? 'draws' : 'losses');
      jingle(won ? [523, 659, 784, 1046] : draw ? [440, 440] : [392, 330, 262]);
      setOver({ title: draw ? 'DRAW 🤝' : won ? (cupRound === 3 ? 'CHAMPION 🏆' : 'YOU WIN 🎉') : 'YOU LOSE 😬', prize, next: gameId ? null : next });
    }

    meter.onpointerdown = (e) => { if (!canShoot()) return; audio ||= new AudioContext(); meter.setPointerCapture(e.pointerId); pullStart = e.clientX; };
    meter.onpointermove = (e) => { if (pullStart === null) return; pullTo(e); drag = { pulling: true }; tellNow(); drag = null; };
    meter.onpointerup = () => { release(true); tellNow(true); };
    meter.onpointercancel = () => release(false);

    nudge.current = (d) => {
      if (!canShoot()) return;
      angle += d; setLock(true); setHint(false);
      drag = { fine: true }; tellNow(); drag = null;
    };
    function tick(dt, now) {
      const key = `${s.turn}:${s.shots || 0}:${s.skips || 0}`;
      const waiting = !!gameId && joined < 2;
      if (key !== turnKey || shot || waiting) {
        if (key !== turnKey) { setLock(false); pullStart = null; }
        turnKey = key; left_ = turnLimit(s);
      } else if (s.winner === null && !pausedRef.current) left_ -= dt;
      if (left_ <= 0 && !shot && !busy && s.winner === null) {
        if (!gameId) {
          skipTurn(s); plan = null; drag = null; aimDrag = null; call8 = null; pull = 0; setPower(0);
          setShout({ text: "TIME'S UP! TURN SKIPPED", key: Date.now() }); redraw((n) => n + 1);
        } else if (reported !== key && (seat === s.turn || left_ < -10.5)) {
          reported = key; drag = null; aimDrag = null; pull = 0; setPower(0);
          call({ token, timeout: true }).then((data) => { receive(data); if (data.state?.msg.startsWith("Time's")) setShout({ text: "TIME'S UP! TURN SKIPPED", key: Date.now() }); else reported = ''; live?.send({ type: 'broadcast', event: 'moved', payload: {} }); });
        }
      }
      if (now - shownAt > 200) { shownAt = now; setClock({ left: Math.max(0, Math.ceil(left_)), total: turnLimit(s) }); }
    }

    let frame, last = performance.now(), saved = 0, dropped = 0;
    function loop(now) {
      saved += pausedRef.current ? 0 : Math.min(0.05, (now - last) / 1000) * 1.15; // game speed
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
        view.labels[b.id].position.set(b.x, 2 * R + 0.2, b.y);
        view.labels[b.id].visible = !b.out && b.id > 0;
      }
      if (shot && shot.potted.length !== dropped) { dropped = shot.potted.length; redraw((n) => n + 1); }
      // Computer's turn: think, swing the cue into line, draw it back, then strike.
      if (vsBot && !pausedRef.current && s.turn === 1 && !shot && s.winner === null) {
        plan ||= { start: now, from: angle, move: null };
        const age = now - plan.start;
        if (!plan.move && age > 300) { plan.move = botShot(s, skill); plan.start = now - 300; }
        else if (plan.move) {
          const turnBy = Math.atan2(Math.sin(plan.move.angle - plan.from), Math.cos(plan.move.angle - plan.from));
          angle = plan.from + turnBy * Math.min(1, (age - 300) / 900);
          pull = plan.move.power * Math.min(1, Math.max(0, (age - 1400) / 700));
          if (age > 2400) { call8 = plan.move.call ?? null; shot = strike(s, plan.move.angle, plan.move.power, call8); sound(300, plan.move.power); plan = null; pull = 0; }
        }
      }
      tick(Math.min(0.5, (now - (tickAt || now)) / 1000), now); tickAt = now;
      const idle = canShoot();
      // Show the friend's cue, smoothed between updates.
      if (remote && (shot || s.winner !== null || remote.seat !== s.turn || now - remote.at > 15000)) remote = null;
      if (remote) {
        angle += Math.atan2(Math.sin(remote.angle - angle), Math.cos(remote.angle - angle)) * 0.3;
        pull += (remote.pull - pull) * 0.3;
        if (s.hand) Object.assign(s.balls[0], { x: remote.x, y: remote.y });
      } else if (!drag && !plan && pullStart === null) pull = 0;
      const aiming = idle || !!plan?.move || !!remote;
      view.cue.visible = view.line.visible = view.ghost.visible = aiming;
      view.line.material.transparent = true;
      view.line.material.opacity = lock || plan || remote ? 1 : 0.5;
      view.line.material.color.set(lock ? 0xffe14d : 0xffffff);
      view.next.visible = false;
      if (aiming) aim();
      marker.visible = !shot && s.winner === null && needCall() && call8 !== null;
      if (marker.visible) marker.position.set(POCKETS[call8].x, 1, POCKETS[call8].y);
      view.renderer.render(view.scene, view.camera);
      frame = requestAnimationFrame(loop);
    }
    frame = requestAnimationFrame(loop);
    if (gameId && (accepted || sessionStorage.getItem('pool-' + gameId) || sessionStorage.getItem('host-' + gameId))) poll();

    return () => {
      alive = false;
      if (live) sb.removeChannel(live);
      clearTimeout(timer);
      clearTimeout(lockHintTimer.current);
      clearTimeout(wrongTimer.current);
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
    const { id } = await (await fetch('/api/games', { method: 'POST', body: JSON.stringify({ rules: read('rules', 'classic') }) })).json();
    location.href = '/game/' + id;
  };

  const s = game.current;
  const name = (p) => (vsBot ? (p ? 'Computer 🤖' : 'You') : `Player ${p + 1}`);
  const onEightNow = s.rules === 'classic' && !s.breaking && !!s.groups && !left(s, s.groups[s.turn]);
  potOrder.current = potOrder.current.filter((id) => s.balls[id].out);
  for (const b of s.balls) if (b.id && b.out && !potOrder.current.includes(b.id)) potOrder.current.push(b.id);
  return (
    <main>
      <header>
        <div className="mid">
          <span aria-label={`Player ${s.turn + 1}'s turn`}>{s.turn === 0 ? '◀' : '▶'}</span>
          <Clock key={round} stopped={paused || !!over || s.winner !== null || (!!gameId && net.joined < 2)} />
          {!gameId && <button aria-label="Pause" onClick={() => setPaused(true)}>⏸</button>}
        </div>
        {[0, 1].map((p) => {
          const potted = s.groups ? s.balls.filter((b) => !b.out && b.id && b.id !== 8 && (b.id > 8) === !!s.groups[p]) : [];
          return (
            <div key={p} className={`player ${s.turn === p ? 'on' : ''}`}>
              <b>{name(p)}{net.seat === p ? ' (you)' : ''} {s.groups ? (s.groups[p] ? '· Stripes' : '· Solids') : ''}{s.groups && !left(s, s.groups[p]) ? ' · 8-ball!' : ''}</b>
              <span className={`avatar ${s.turn === p && clock.left <= 5 ? 'urgent' : ''}`} style={s.turn === p ? { '--f': clock.left / clock.total, '--c': clock.left <= 5 ? '#ff3b30' : clock.left <= clock.total / 2 ? '#facc15' : '#4ade80' } : undefined}>
                <i>{vsBot && p ? '🤖' : '🎱'}</i>{s.turn === p && <b>{clock.left}</b>}
              </span>
              <div className="tray">
                {Array.from({ length: 7 }, (_, i) => (
                  <span key={i} className="slot" style={potted[i] && { background: potted[i].id > 8 ? `linear-gradient(#fff 18%, ${COLORS[potted[i].id - 8]} 18% 82%, #fff 82%)` : COLORS[potted[i].id % 8] }}>{potted[i] && <em>{potted[i].id}</em>}</span>
                ))}
              </div>
            </div>
          );
        })}
      </header>
      <div className="play">
        <div ref={mount} className="table" />
        <Rail ids={potOrder.current} />
        {mode === 'table' && <p className="potline">{(TABLES[stake] || TABLES[0]).name} · Pot 🪙 {(TABLES[stake] || TABLES[0]).prize.toLocaleString()}</p>}
        <Shout shout={shout} />
        {hint && <p className="tip">Drag to aim, then drag the power bar and let go</p>}
        {lockHint && <p className="tip lock">🔒 Aim locked. Drag power to shoot.</p>}
        {wrongAim && <p className="tip wrong">{wrongAim}</p>}
        {onEightNow && !wrongAim && <p className="tip lock">🎯 8-ball! Tap a pocket or just shoot</p>}
      </div>
      {gameId && net.joined === 2 && <Chat messages={chat} seat={net.seat} onSend={(t) => sendRef.current(t)} />}
      <footer>
        <span>🪙 {coins}</span>
        <a href="/" style={{ color: '#fff' }}>Home</a>
        <p role="status">{net.error || (gameId && net.joined < 2 ? 'Waiting for your friend to join…' : s.msg.replace(/Player ([12])('s)?/g, (_, n, own) => name(n - 1) === 'You' ? (own ? 'Your' : 'You') : name(n - 1) + (own || '')))}</p>
        <div className="controls">
          <div className="fine">
            <button aria-label="Nudge aim left" onClick={() => nudge.current(-0.004)}>‹</button>
            <div className="wheel" style={{ touchAction: 'none' }}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); wheel.current = e.clientX; }}
              onPointerMove={(e) => { if (wheel.current === null) return; const dx = e.clientX - wheel.current; wheel.current = e.clientX; nudge.current(dx * 0.0015); e.currentTarget.style.backgroundPositionX = `${(parseFloat(e.currentTarget.style.backgroundPositionX) || 0) + dx}px`; }}
              onPointerUp={() => { wheel.current = null; }} onPointerCancel={() => { wheel.current = null; }}>
              <span>‹ fine aim ›</span>
            </div>
            <button aria-label="Nudge aim right" onClick={() => nudge.current(0.004)}>›</button>
          </div>
          <div className="row">
            <button className="spin" aria-label="Set spin" aria-expanded={spinOpen} onClick={() => setSpinOpen(!spinOpen)}>
              <i style={{ left: `${50 + spin.x * 34}%`, top: `${50 - spin.y * 34}%` }} />
            </button>
            <div ref={powerRef} className="pbar" style={{ '--p': power }} role="meter" aria-label="Shot power" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(power * 100)}>
              <i />
              <b>{power > 0 ? `${Math.round(power * 100)}%` : 'Drag → for power, let go to shoot'}</b>
            </div>
          </div>
          {spinOpen && (
            <div className="spinpad">
              {[['Follow', 0, 1], ['Left', -1, 0], ['Center', 0, 0], ['Right', 1, 0], ['Draw', 0, -1]].map(([label, x, y]) => (
                <button key={label} aria-pressed={spin.x === x && spin.y === y} onClick={() => { spinRef.current = { x, y }; setSpin({ x, y }); setSpinOpen(false); }}>{label}</button>
              ))}
            </div>
          )}
        </div>
        {gameId ? <button onClick={invite}>Invite</button> : (
          <>
            <button onClick={online}>Play online</button>
            {mode !== 'cup' && mode !== 'table' && <button onClick={() => setRound(round + 1)}>New rack</button>}
          </>
        )}
      </footer>
      {paused && (
        <div className="overlay">
          <h2>Paused</h2>
          <button onClick={() => setPaused(false)}>Resume</button>
          <a href="/">Back to Lobby</a>
        </div>
      )}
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
              {over.won !== undefined && (
                <div className="pair">
                  {[0, 1].map((p) => <div key={p} className={over.draw || s.winner === p ? 'win' : 'lost'}><i>{vsBot && p ? '🤖' : '🎱'}</i><b>{name(p)}</b></div>)}
                </div>
              )}
              {over.reason && <p>{over.reason}</p>}
              {over.won && over.prize > 0 && <div className="pot fly">🪙<em>🪙</em><em>🪙</em></div>}
              <p>Balance 🪙 {coins} · Wins toward missions: {getStats().wins}</p>
              <button onClick={() => navigator.share?.({ text: 'Play me on Campus Pool', url: location.origin }).catch(() => {}) ?? navigator.clipboard?.writeText(location.origin)}>Share</button>
              {over.prize > 0 && <p>+{over.prize} coins</p>}
              {over.next && <button onClick={() => {
                if (mode === 'table') {
                  const t = TABLES[stake] || TABLES[0];
                  if (getCoins() < t.entry) { location.href = '/'; return; }
                  addCoins(-t.entry); setCoins(getCoins()); sessionStorage.setItem('stake', stake);
                }
                setRound(round + 1);
              }}> {over.next === 'Play again' ? 'Rematch' : over.next}</button>}
            </>
          )}
          <a href="/">Back to Lobby</a>
        </div>
      )}
    </main>
  );
}