import * as THREE from 'three';
import { W, H, R, POCKETS } from './sim';
import { CUES } from './tables';

export const COLORS = ['#f7f4ea', '#f2b705', '#1d4ed8', '#d62828', '#6d28d9', '#f97316', '#15803d', '#7f1d1d', '#111111'];
const M = 10;

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const THEMES = {
  classic: ['Classic green', '#8cc63f', '#2f6b1f', '#35a32a', '#6b3418'],
  ocean: ['Ocean', '#19d3f5', '#046c97', '#0a86ad', '#2b2f36'],
  emerald: ['Emerald', '#2fbf71', '#0b5c36', '#0f7a48', '#4a2412'],
  royal: ['Royal', '#8b5cf6', '#3b1478', '#5b21b6', '#16111f'],
  lava: ['Lava', '#f0553a', '#7a130c', '#a3231a', '#1c1210'],
};
const theme = () => { try { return THEMES[localStorage.getItem('table')] || THEMES.classic; } catch { return THEMES.classic; } };

const tableTexture = () => canvas((W + M * 2) * 8, (H + M * 2) * 8, (g) => {
  g.scale(8, 8);
  g.translate(W / 2 + M, H / 2 + M);
  const box = (m, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(-W / 2 - m, -H / 2 - m, W + 2 * m, H + 2 * m, r); g.fill(); };
  const dot = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const [, inner, outer, cushion, frame] = theme();
  box(M, 8, frame);
  // polished wood grain and a brass trim
  g.strokeStyle = '#ffffff18'; g.lineWidth = 0.4;
  for (let y = -H / 2 - M + 2; y < H / 2 + M; y += 1.7) { g.beginPath(); g.moveTo(-W / 2 - M + 3, y); g.bezierCurveTo(-30, y + 1, 30, y - 1, W / 2 + M - 3, y); g.stroke(); }
  g.strokeStyle = '#e9b44c'; g.lineWidth = 0.9; g.strokeRect(-W / 2 - 5, -H / 2 - 5, W + 10, H + 10);
  box(4, 2, cushion);
  g.strokeStyle = '#ffffff55'; g.lineWidth = 0.5; g.strokeRect(-W / 2 - 3, -H / 2 - 3, W + 6, H + 6);
  const felt = g.createRadialGradient(0, 0, 5, 0, 0, W * 0.6);
  felt.addColorStop(0, inner); felt.addColorStop(1, outer);
  box(0, 0, felt);
  g.fillStyle = '#ffffff55'; g.fillRect(-50, -H / 2, 0.5, H);
  dot(-50, 0, 0.9, '#fff'); dot(50, 0, 0.9, '#fff'); // head and foot spots
  for (const x of [-75, -50, -25, 25, 50, 75]) for (const y of [-57, 57]) dot(x, y, 1, '#eee');
  for (const y of [-25, 0, 25]) for (const x of [-107, 107]) dot(x, y, 1, '#eee');
  const gold = g.createLinearGradient(-W / 2, -H / 2, W / 2, H / 2);
  [[0, '#fff0b0'], [0.3, '#c8862a'], [0.55, '#ffd97a'], [1, '#8a5514']].forEach(([at, c]) => gold.addColorStop(at, c));
  for (const x of [-1, 1]) for (const y of [-1, 1]) dot(x * (W / 2 + 1.5), y * (H / 2 + 1.5), 8.5, gold);
  for (const p of POCKETS) { dot(p.x, p.y, p.r + 1.5, '#b8bec8'); dot(p.x, p.y, p.r + 0.6, '#3a0d09'); dot(p.x, p.y, p.r - 0.6, '#050505'); }
});

export const ballTexture = (id) => canvas(512, 256, (g) => {
  const color = COLORS[id > 8 ? id - 8 : id];
  g.fillStyle = id > 8 ? COLORS[0] : color; g.fillRect(0, 0, 512, 256);
  if (id > 8) { g.fillStyle = color; g.fillRect(0, 72, 512, 112); }
  for (const x of [0, 256, 512]) { g.fillStyle = id ? '#fff' : '#d62828'; g.beginPath(); g.arc(x, 128, 12, 0, 7); g.fill(); }
});

// Upright overlay per ball, so solids and stripes always look different.
const labelTexture = (id) => canvas(256, 256, (g) => {
  const color = COLORS[id > 8 ? id - 8 : id];
  g.save(); g.beginPath(); g.arc(128, 128, 122, 0, 7); g.clip();
  g.fillStyle = id > 8 ? '#fff' : color; g.fillRect(0, 0, 256, 256);
  if (id > 8) { g.fillStyle = color; g.fillRect(0, 62, 256, 132); }
  const shade = g.createRadialGradient(100, 90, 60, 128, 128, 124);
  shade.addColorStop(0, '#0000'); shade.addColorStop(1, '#0007');
  g.fillStyle = shade; g.fillRect(0, 0, 256, 256);
  g.restore();
  g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 6;
  g.beginPath(); g.arc(128, 128, 72, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${id > 9 ? 98 : 118}px Arial, sans-serif`;
  g.fillText(id, 128, id === 6 || id === 9 ? 122 : 136);
  if (id === 6 || id === 9) g.fillRect(98, 174, 60, 12);
});

export function createScene(mount) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 500);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 3));
  renderer.shadowMap.enabled = true;
  mount.appendChild(renderer.domElement);

  const flat = (material, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W + M * 2, H + M * 2), material);
    m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m);
    return m;
  };
  flat(new THREE.MeshBasicMaterial({ map: tableTexture(), transparent: true }), 0);
  flat(new THREE.ShadowMaterial({ opacity: 0.4 }), 0.05).receiveShadow = true;
  scene.add(new THREE.AmbientLight(0xffffff, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(-40, 120, -40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130 });
  scene.add(sun);

  const geometry = new THREE.SphereGeometry(R * 1.12, 32, 24); // drawn a little larger so numbers read on phones
  const balls = Array.from({ length: 16 }, (_, id) => {
    const m = new THREE.Mesh(geometry, new THREE.MeshPhongMaterial({ map: ballTexture(id), shininess: 90, specular: 0x555555 }));
    m.castShadow = true; scene.add(m);
    return m;
  });

  const labels = balls.map((_, id) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.24, R * 2.24), new THREE.MeshBasicMaterial({ map: id ? labelTexture(id) : null, transparent: true, depthTest: false }));
    m.visible = false; m.renderOrder = 2; scene.add(m);
    return m;
  });

  const cue = new THREE.Group();
  for (const [from, length, a, b, color] of [[0, 1.5, 0.5, 0.5, 0x2b6cb0], [1.5, 55, 0.5, 1, (CUES[Number(typeof localStorage === 'undefined' ? 0 : localStorage.getItem('cue'))] || CUES[0]).color], [56.5, 30, 1, 1.3, 0x1c1210]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(a, b, length, 16), new THREE.MeshPhongMaterial({ color }));
    m.rotation.z = -Math.PI / 2; m.position.x = -from - length / 2; cue.add(m);
  }
  scene.add(cue);

  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const line = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.7), white);
  const next = line.clone();
  const ghost = new THREE.Mesh(new THREE.RingGeometry(R - 0.5, R, 32), white);
  ghost.rotation.x = -Math.PI / 2;
  scene.add(line, next, ghost);

  function resize() {
    const w = mount.clientWidth, h = mount.clientHeight, tall = h > w;
    const s = Math.max((tall ? H + 2 * M + 2 : W + 2 * M + 2) / w, (tall ? W + 2 * M + 2 : H + 2 * M + 2) / h);
    Object.assign(camera, { left: (-w * s) / 2, right: (w * s) / 2, top: (h * s) / 2, bottom: (-h * s) / 2 });
    camera.position.set(0, 200, 0);
    camera.up.set(tall ? 1 : 0, 0, tall ? 0 : -1);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    for (const m of labels) m.rotation.set(-Math.PI / 2, 0, tall ? -Math.PI / 2 : 0);
    renderer.setSize(w, h);
  }
  return { labels, scene, camera, renderer, balls, cue, line, next, ghost, resize };
}