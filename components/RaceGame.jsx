'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { addCoins } from '../lib/coins';
 
const LAPS = 3, ROAD = 16;
 
function makeCar(color) {
  const car = new THREE.Group();
  const part = (geo, c, x, y, z) => {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: c }));
    m.position.set(x, y, z); car.add(m); return m;
  };
  part(new THREE.BoxGeometry(2.2, 0.7, 4.2), color, 0, 0.8, 0);
  part(new THREE.BoxGeometry(1.7, 0.7, 1.8), 0x14213d, 0, 1.45, -0.3);
  part(new THREE.BoxGeometry(2.4, 0.15, 0.6), color, 0, 1.5, -2);
  const wheel = new THREE.CylinderGeometry(0.55, 0.55, 0.5, 16).rotateZ(Math.PI / 2);
  for (const x of [-1.15, 1.15]) for (const z of [-1.4, 1.4]) part(wheel, 0x111111, x, 0.55, z);
  return car;
}
 
export default function RaceGame() {
  const mount = useRef(null);
  const held = useRef({});
  const [run, setRun] = useState(0);
  const [hud, setHud] = useState({ lap: 1, place: 4, speed: 0, nitro: 100, count: 3, result: null });
 
  useEffect(() => {
    const el = mount.current;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf7a46b);
    scene.fog = new THREE.Fog(0xf7a46b, 80, 260);
    const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 600);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x335522, 2));
    const sun = new THREE.DirectionalLight(0xffe0b0, 1.5);
    sun.position.set(50, 80, 20); scene.add(sun);
 
    const curve = new THREE.CatmullRomCurve3(
      [[0, 0], [90, -20], [150, 40], [120, 130], [40, 110], [-20, 170], [-120, 140], [-140, 40], [-80, -30]]
        .map(([x, z]) => new THREE.Vector3(x, 0, z)), true);
    const length = curve.getLength();
    const up = new THREE.Vector3(0, 1, 0);
    const at = (s) => {
      const u = (((s % length) + length) % length) / length;
      const p = curve.getPointAt(u), t = curve.getTangentAt(u);
      return { p, t, right: new THREE.Vector3().crossVectors(t, up).normalize() };
    };
    const ribbon = (from, to, y, color) => {
      const pos = [], index = [], n = 500;
      for (let i = 0; i <= n; i++) {
        const { p, right } = at((i / n) * length);
        for (const off of [from, to]) pos.push(p.x + right.x * off, y, p.z + right.z * off);
        if (i < n) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(index);
      scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })));
    };
    ribbon(-ROAD / 2, ROAD / 2, 0.02, 0x333842);
    for (const side of [-1, 1]) ribbon(side * ROAD / 2, side * (ROAD / 2 + 1), 0.04, 0xd62828);
    ribbon(-0.15, 0.15, 0.05, 0xffffff);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshLambertMaterial({ color: 0x3f8f45 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; scene.add(ground);
 
    const leaves = new THREE.ConeGeometry(2.2, 6, 8), green = new THREE.MeshLambertMaterial({ color: 0x1f6b35 });
    for (let s = 0; s < length; s += 14)
      for (const side of [-1, 1]) {
        const { p, right } = at(s);
        const tree = new THREE.Mesh(leaves, green);
        tree.position.copy(p).addScaledVector(right, side * (ROAD / 2 + 6 + Math.random() * 8)).setY(3);
        scene.add(tree);
      }
    const gate = new THREE.Mesh(new THREE.BoxGeometry(ROAD + 3, 1.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xffc53d }));
    gate.position.copy(at(0).p).setY(7); gate.lookAt(at(0).t.clone().add(gate.position)); scene.add(gate);
 
    const cars = [0xffc53d, 0x1d4ed8, 0xd62828, 0x6d28d9].map((color, i) => {
      const mesh = makeCar(color); scene.add(mesh);
      return { mesh, s: i ? i * 6 : 0, d: [0, -4, 4, -3][i], v: 0, top: [0, 43, 46, 48][i] + Math.random() * 2, done: 0 };
    });
    const me = cars[0];
 
    const resize = () => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    const observer = new ResizeObserver(resize); observer.observe(el);
    const keys = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowDown: 'brake', s: 'brake', ' ': 'nitro' };
    const key = (e) => { const k = keys[e.key]; if (k) { e.preventDefault(); held.current[k] = e.type === 'keydown'; } };
    window.addEventListener('keydown', key); window.addEventListener('keyup', key);
 
    let frame, last = performance.now(), time = -3, nitro = 100, finished = 0, shown = 0;
    let result = null;
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now; time += dt;
      const input = held.current;
      if (time > 0) {
        const boost = input.nitro && nitro > 0;
        nitro = Math.max(0, Math.min(100, nitro + (boost ? -35 : 6) * dt));
        const offRoad = Math.abs(me.d) > ROAD / 2;
        const target = result ? 0 : input.brake ? 16 : offRoad ? 18 : boost ? 66 : 49;
        me.v += (target - me.v) * Math.min(1, dt * (target < me.v ? 2.2 : 0.8));
        const a = at(me.s).t, b = at(me.s + 8).t;
        const turn = a.z * b.x - a.x * b.z; // above zero in a left bend
        me.d += (((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 13 + turn * me.v * 0.9) * Math.min(1, me.v / 15) * dt;
        me.d = Math.max(-ROAD / 2 - 3, Math.min(ROAD / 2 + 3, me.d));
        for (const c of cars) {
          if (c !== me) {
            c.v += (c.top - c.v) * dt * 0.7;
            if (Math.abs(c.s - me.s) < 4.5 && Math.abs(c.d - me.d) < 2.4) {
              const ahead = c.s > me.s;
              (ahead ? me : c).v *= 1 - 2.5 * dt;
              me.d += (me.d > c.d ? 1 : -1) * 6 * dt;
            }
          }
          c.s += c.v * dt;
          if (!c.done && c.s >= LAPS * length) c.done = ++finished;
        }
        if (me.done && !result) {
          const prize = [60, 30, 10, 0][me.done - 1];
          addCoins(prize);
          result = { place: me.done, prize };
        }
      }
      for (const c of cars) {
        const { p, t, right } = at(c.s);
        c.mesh.position.copy(p).addScaledVector(right, c.d);
        c.mesh.lookAt(c.mesh.position.clone().add(t));
      }
      const { p, t, right } = at(me.s);
      camera.position.copy(p).addScaledVector(right, me.d * 0.85).addScaledVector(t, -11).setY(5.5);
      camera.lookAt(p.addScaledVector(right, me.d * 0.85).addScaledVector(t, 7).setY(1));
      renderer.render(scene, camera);
      if (now - shown > 100) {
        shown = now;
        setHud({
          lap: Math.min(LAPS, Math.floor(me.s / length) + 1),
          place: me.done || 1 + cars.filter((c) => c !== me && (c.done || c.s > me.s)).length,
          speed: Math.round(me.v * 3.6), nitro: Math.round(nitro),
          count: time < 0 ? Math.ceil(-time) : time < 1 ? 'GO!' : null, result,
        });
      }
      frame = requestAnimationFrame(loop);
    }
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('keydown', key); window.removeEventListener('keyup', key);
      held.current = {};
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [run]);
 
  const pad = (name, label) => {
    const set = (on) => () => { held.current[name] = on; };
    return <button aria-label={name} onPointerDown={set(true)} onPointerUp={set(false)} onPointerLeave={set(false)} onPointerCancel={set(false)} onContextMenu={(e) => e.preventDefault()}>{label}</button>;
  };
 
  return (
    <main className="race">
      <div ref={mount} className="road" />
      <div className="hud">
        <Link href="/">← Home</Link>
        <b>Lap {hud.lap}/{LAPS}</b><b>P{hud.place}/4</b><b>{hud.speed} km/h</b>
      </div>
      {hud.count && <div className="count">{hud.count}</div>}
      <div className="pads">
        <div>{pad('left', '◀')}{pad('right', '▶')}</div>
        <div>{pad('brake', 'Brake')}{pad('nitro', `Nitro ${hud.nitro}%`)}</div>
      </div>
      {hud.result && (
        <div className="overlay">
          <h2>{hud.result.place === 1 ? 'YOU WIN 🏆' : `You came number ${hud.result.place}`}</h2>
          <p>+{hud.result.prize} coins</p>
          <button onClick={() => setRun(run + 1)}>Race again</button>
          <Link href="/">Home</Link>
        </div>
      )}
    </main>
  );
}
 