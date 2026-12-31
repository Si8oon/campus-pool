// Pure physics and 8-ball rules: no DOM or Three.js, so a server can run it too.
export const W = 200, H = 100, R = 2.6, DT = 1 / 480, MAX_SPEED = 540;
export const POCKETS = [-1, 0, 1].flatMap((i) => [-1, 1].map((j) => ({ x: (i * W) / 2, y: (j * H) / 2, r: i ? 6 : 5 })));
 
export function newGame() {
  const balls = Array.from({ length: 16 }, (_, id) => ({ id, x: -50, y: 0, vx: 0, vy: 0, out: false }));
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 15, 7];
  let n = 0;
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++)
      Object.assign(balls[order[n++]], { x: 45 + row * R * 1.733, y: (i - row / 2) * R * 2.002 });
  return { balls, turn: 0, groups: null, hand: false, winner: null, breaking: true, msg: 'Player 1 to break' };
}
 
export const fits = (s, x, y) =>
  Math.abs(x) <= W / 2 - R && Math.abs(y) <= H / 2 - R &&
  s.balls.every((b) => !b.id || b.out || Math.hypot(b.x - x, b.y - y) >= 2 * R);
 
export const left = (s, group) => s.balls.filter((b) => !b.out && (group ? b.id > 8 : b.id > 0 && b.id < 8)).length;
 
export function strike(s, angle, power) {
  const cue = s.balls[0];
  cue.vx = Math.cos(angle) * power * MAX_SPEED;
  cue.vy = Math.sin(angle) * power * MAX_SPEED;
  s.hand = false;
  return { first: null, potted: [], onEight: !!s.groups && !left(s, s.groups[s.turn]) };
}
 
// Advances one fixed step. Returns true while anything is still moving.
export function step(balls, shot, onSound = () => {}) {
  for (const b of balls) {
    const v = Math.hypot(b.vx, b.vy);
    if (b.out || !v) continue;
    const k = Math.max(0, v - (v * 0.72 + 14) * DT) / v;
    b.vx *= k; b.vy *= k;
    b.x += b.vx * DT; b.y += b.vy * DT;
    if (POCKETS.some((p) => Math.hypot(b.x - p.x, b.y - p.y) < p.r)) {
      Object.assign(b, { out: true, vx: 0, vy: 0 });
      shot.potted.push(b.id); onSound(120, 1);
      continue;
    }
    for (const [pos, vel, half] of [['x', 'vx', W / 2 - R], ['y', 'vy', H / 2 - R]])
      if (Math.abs(b[pos]) > half) {
        b[pos] = Math.sign(b[pos]) * half; b[vel] *= -0.84;
        onSound(180, Math.abs(b[vel]) / 200);
      }
  }
  for (let i = 0; i < 16; i++)
    for (let j = i + 1; j < 16; j++) {
      const a = balls[i], b = balls[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (!d || d >= 2 * R) continue;
      if (!i && shot.first === null) shot.first = b.id;
      const nx = dx / d, ny = dy / d, o = (2 * R - d) / 2;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      const p = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (p <= 0) continue;
      const k = p * 0.98;
      a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny;
      onSound(900, p / 200);
    }
  return balls.some((b) => !b.out && (b.vx || b.vy));
}
 
export function finish(s, shot) {
  s.shots = (s.shots || 0) + 1;
  const me = s.turn, cue = s.balls[0];
  const mine = (id) => id !== 0 && id !== 8 && (!s.groups || (id > 8) === !!s.groups[me]);
  const legal = shot.first !== null && (shot.onEight ? shot.first === 8 : mine(shot.first));
  const foul = cue.out || !legal;
  if (shot.potted.includes(8)) {
    if (s.breaking) {
      let x = 45;
      while (!fits(s, x, 0) && x > -90) x -= 1;
      Object.assign(s.balls[8], { x, y: 0, out: false });
    } else {
      s.winner = shot.onEight && !foul ? me : 1 - me;
      s.msg = `Player ${s.winner + 1} wins!`;
      return;
    }
  }
  let keep = false;
  if (!foul) {
    const own = shot.potted.find(mine);
    if (own !== undefined) {
      keep = true;
      if (!s.groups && !s.breaking) {
        s.groups = [0, 0];
        s.groups[me] = own > 8 ? 1 : 0;
        s.groups[1 - me] = 1 - s.groups[me];
      }
    }
  }
  s.breaking = false;
  if (!keep) s.turn = 1 - me;
  if (foul) {
    let x = -50;
    while (!fits(s, x, 0) && x > -97) x -= 1;
    Object.assign(cue, { x, y: 0, out: false, vx: 0, vy: 0 });
    s.hand = true;
  }
  if (s.shots >= 40) { // shot limit: fewer balls left wins, level is a draw
    const [a, b] = s.groups ? s.groups.map((g) => left(s, g)) : [0, 0];
    s.winner = a === b ? -1 : a < b ? 0 : 1;
    s.msg = s.winner < 0 ? 'Draw!' : `Player ${s.winner + 1} wins on balls!`;
    return;
  }
  s.msg = (foul ? 'Foul! Ball in hand. ' : keep ? 'Nice shot. ' : '') + `Player ${s.turn + 1}'s turn`;
}
 