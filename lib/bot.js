import { W, H, R, POCKETS, strike, step, finish, left } from './sim';

// Aims at ghost-ball spots, plays each option out in the simulator and keeps the best.
export function botShot(s, level) {
  if (s.breaking) return { angle: (Math.random() - 0.5) * 0.06, power: 1 };
  const me = s.turn, cue = s.balls[0];
  const onEight = s.groups && !left(s, s.groups[me]);
  const targets = s.balls.filter((b) => b.id && !b.out && (onEight ? b.id === 8 : b.id !== 8 && (!s.groups || (b.id > 8) === !!s.groups[me])));
  const options = [];
  for (const b of targets) {
    options.push({ angle: Math.atan2(b.y - cue.y, b.x - cue.x), cut: 0.1 });
    for (const p of POCKETS) {
      const a = Math.atan2(p.y - b.y, p.x - b.x);
      const x = b.x - Math.cos(a) * 2 * R, y = b.y - Math.sin(a) * 2 * R;
      const angle = Math.atan2(y - cue.y, x - cue.x);
      const cut = Math.cos(angle - a);
      if (cut > 0.3 && Math.abs(x) < W / 2 && Math.abs(y) < H / 2) options.push({ angle, cut });
    }
  }
  options.sort((a, b) => b.cut - a.cut);
  let best = { angle: 0, power: 0.6, score: -Infinity };
  for (const o of options.slice(0, 6 + level * 8))
    for (const power of [0.3, 0.5, 0.75]) {
      const copy = structuredClone(s);
      const shot = strike(copy, o.angle, power);
      for (let i = 0; i < 20000 && step(copy.balls, shot); i++);
      shot.call = shot.pockets[8] ?? null; // the computer calls where it expects the 8 to drop
      finish(copy, shot);
      let score = o.cut + (copy.turn === me ? 10 : 0) - (copy.hand ? 20 : 0);
      if (copy.winner !== null) score = copy.winner === me ? 100 : -100;
      if (score > best.score) best = { angle: o.angle, power, score, call: shot.call };
    }
  const wobble = [0, 0.07, 0.025, 0.004][level];
  return { angle: best.angle + (Math.random() - 0.5) * wobble, power: best.power, call: best.call };
}