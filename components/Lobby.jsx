'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { ballTexture, THEMES } from '../lib/scene';
import { addCoins, getCoins, getStats, rank, dailyReward, claimDaily, read, write } from '../lib/coins';

export default function Lobby() {
  const mount = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [coins, setCoins] = useState(null);
  const [me, setMe] = useState(null);
  const [table, setTable] = useState('classic');
  const [rules, setRules] = useState('classic');
  useEffect(() => setRules(read('rules', 'classic')), []);
  const [from, setFrom] = useState('');
  useEffect(() => {
    setTable(localStorage.getItem('table') || 'classic');
    fetch('/api/where').then((r) => r.json()).then(({ country }) => {
      if (!country) return;
      const flag = String.fromCodePoint(...[...country].map((c) => 127397 + c.charCodeAt(0)));
      setFrom(`${flag} Playing from ${new Intl.DisplayNames(['en'], { type: 'region' }).of(country)}`);
    }).catch(() => {});
  }, []);
  const nextTable = () => {
    const ids = Object.keys(THEMES), id = ids[(ids.indexOf(table) + 1) % ids.length];
    localStorage.setItem('table', id);
    setTable(id);
  };
  const refresh = () => {
    setCoins(getCoins());
    setMe({ stats: getStats(), daily: dailyReward(), name: read('name', ''), mute: read('mute', false) });
  };
  useEffect(refresh, []);
  const cup = () => {
    if (getCoins() < 50) return setError('You need 50 coins. Win a game first.');
    addCoins(-50);
    sessionStorage.setItem('cup', 1);
    location.href = '/play?mode=cup';
  };

  useEffect(() => {
    const el = mount.current;
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x04141a, 25, 70);
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
    camera.position.z = 30;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const lamps = [0xff2bd6, 0x22d3ee, 0xffc53d].map((color) => {
      const lamp = new THREE.PointLight(color, 900);
      scene.add(lamp);
      return lamp;
    });

    const rand = (n) => (Math.random() - 0.5) * n;
    const floaters = [];
    const add = (mesh) => {
      mesh.position.set(rand(50), rand(40), rand(30) - 5);
      mesh.rotation.set(rand(6), rand(6), rand(6));
      scene.add(mesh);
      floaters.push({ mesh, speed: 0.8 + Math.random() * 2, spin: rand(1.6), phase: rand(6) });
    };
    const sphere = new THREE.SphereGeometry(1.5, 32, 24);
    for (let id = 1; id <= 15; id++)
      add(new THREE.Mesh(sphere, new THREE.MeshPhongMaterial({ map: ballTexture(id), shininess: 120, specular: 0x888888 })));
    const disc = new THREE.CylinderGeometry(1.2, 1.2, 0.3, 32);
    const gold = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 80 });
    for (let i = 0; i < 24; i++) {
      const side = new THREE.MeshPhongMaterial({ color: [0xd62828, 0x15803d, 0x1d4ed8, 0x111111][i % 4] });
      const chip = new THREE.Mesh(disc, [side, side, side]);
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.34, 32), gold);
      chip.add(dot);
      add(chip);
    }

    const ring = new THREE.Mesh(new THREE.TorusGeometry(15, 0.15, 12, 120), new THREE.MeshBasicMaterial({ color: 0xff2bd6 }));
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(19, 0.08, 12, 120), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    ring.position.z = ring2.position.z = -12;
    const stars = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 1800 }, () => rand(80)), 3)),
      new THREE.PointsMaterial({ color: 0xffd76a, size: 0.18, transparent: true, blending: THREE.AdditiveBlending })
    );
    scene.add(ring, ring2, stars);

    const mouse = { x: 0, y: 0 };
    const move = (e) => { mouse.x = e.clientX / window.innerWidth - 0.5; mouse.y = e.clientY / window.innerHeight - 0.5; };
    window.addEventListener('pointermove', move);
    const resize = () => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame, last = 0, t = 0;
    const loop = (now) => {
      const dt = calm ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now; t += dt;
      for (const f of floaters) {
        f.mesh.position.y += f.speed * dt;
        if (f.mesh.position.y > 24) f.mesh.position.y = -24;
        f.mesh.position.x += Math.sin(t + f.phase) * dt;
        f.mesh.rotation.x += f.spin * dt;
        f.mesh.rotation.y += dt;
      }
      lamps.forEach((l, i) => l.position.set(Math.cos(t * 0.7 + i * 2.1) * 18, Math.sin(t * 0.9 + i * 2.1) * 14, 8));
      ring.scale.setScalar(1 + Math.sin(t * 2) * 0.03);
      ring2.rotation.z = stars.rotation.y = t * 0.05;
      camera.position.x += (mouse.x * 8 - camera.position.x) * 0.05;
      camera.position.y += (-mouse.y * 6 - camera.position.y) * 0.05;
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', move);
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  const friend = async () => {
    setBusy(true);
    try {
      const { id } = await (await fetch('/api/games', { method: 'POST', body: JSON.stringify({ rules }) })).json();
      sessionStorage.setItem('host-' + id, 1);
      location.href = '/game/' + id;
    } catch {
      setError('Could not create a game. Try again.');
      setBusy(false);
    }
  };

  return (
    <div className="lobby">
      <div ref={mount} className="sky" />
      <div className="menu">
        {me && (
          <section className="profile">
            <input aria-label="Your nickname" placeholder="Your nickname" maxLength={16} value={me.name}
              onChange={(e) => { write('name', e.target.value); setMe({ ...me, name: e.target.value }); }} />
            <span>🎖️ {rank(me.stats.wins)}</span>
            <span>🪙 {coins}</span>
            <button aria-label={me.mute ? 'Turn game sounds on' : 'Turn game sounds off'} onClick={() => { write('mute', !me.mute); refresh(); }}>{me.mute ? '🔇' : '🔊'}</button>
          </section>
        )}
        <h1>CAMPUS<span>POOL</span></h1>
        {me && (
          <>
            <p className="stats">{me.stats.wins} wins · {me.stats.losses} losses · {me.stats.draws} draws · 🔥 {me.stats.streak} in a row</p>
            <button className="daily" disabled={!me.daily.ready} onClick={() => { claimDaily(); refresh(); }}>
              {me.daily.ready ? `🎁 Claim ${me.daily.amount} coins · day ${me.daily.days}` : '✅ Daily reward claimed. Come back tomorrow.'}
            </button>
          </>
        )}
        {from && <p>{from}</p>}
        {THEMES[table] && <button className="daily" style={{ background: THEMES[table][2], color: '#fff' }} onClick={nextTable}>🎱 Table: {THEMES[table][0]} (tap to change)</button>}
        <button className="daily" onClick={() => { const next = rules === 'classic' ? 'arcade' : 'classic'; write('rules', next); setRules(next); }}>
          {rules === 'classic' ? '🎱 Classic rules (tap for Arcade)' : '🕹️ Arcade rules: coins and combos (tap for Classic)'}
        </button>
        <nav className="rack">
          <Link href="/play?mode=bot&level=1" className="tile wide" style={{ '--c': '#f2b705' }}><i>1</i><b>Beat the computer</b><small>Warm up on easy</small></Link>
          <Link href="/play?mode=bot&level=3" className="tile" style={{ '--c': '#d62828' }}><i>2</i><b>Strict mode</b><small>It rarely misses</small></Link>
          <button className="tile" style={{ '--c': '#1d4ed8' }} onClick={friend} disabled={busy}><i>3</i><b>{busy ? 'Setting up…' : 'Challenge a friend'}</b><small>Send a link</small></button>
          <button className="tile" style={{ '--c': '#6d28d9' }} onClick={cup}><i>4</i><b>Campus Cup</b><small>50 coins in, 300 bonus</small></button>
          <Link href="/play?mode=local" className="tile" style={{ '--c': '#15803d' }}><i>5</i><b>Pass and play</b><small>2 players, 1 device</small></Link>
          <Link href="/race" className="tile" style={{ '--c': '#f97316' }}><i>6</i><b>Campus Race</b><small>3 worlds, coins and hazards</small></Link>
        </nav>
        <p role="status">{error}</p>
        <footer><Link href="/rules">Rules, terms and privacy</Link> · Made by Simon</footer>
      </div>
    </div>
  );
}