// Pure physics and 8-ball rules: no DOM or Three.js, so a server can run it too.
export const W = 200, H = 100, R = 3, DT = 1 / 480, MAX_SPEED = 540;
export const POCKETS = [-1, 0, 1].flatMap((i) => [-1, 1].map((j) => ({ x: (i * W) / 2, y: (j * H) / 2, r: i ? 6 : 5 })));

export function newGame(rules = 'arcade') {
  const balls = Array.from({ length: 16 }, (_, id) => ({ id, x: -50, y: 0, vx: 0, vy: 0, out: false }));
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 15, 7];
  let n = 0;
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++)
      Object.assign(balls[order[n++]], { x: 50 + row * R * 1.733, y: (i - row / 2) * R * 2.002 });
  return { rules, kitchen: false, balls, turn: 0, groups: null, hand: false, winner: null, breaking: true, msg: 'Player 1 to break' };
}

export const fits = (s, x, y) =>
  (!s.kitchen || x <= -50) && // behind the head string
  Math.abs(x) <= W / 2 - R && Math.abs(y) <= H / 2 - R &&
  s.balls.every((b) => !b.id || b.out || Math.hypot(b.x - x, b.y - y) >= 2 * R);

export const left = (s, group) => s.balls.filter((b) => !b.out && (group ? b.id > 8 : b.id > 0 && b.id < 8)).length;

export function strike(s, angle, power, call = null, spin = { x: 0, y: 0 }) {
  const cue = s.balls[0];
  cue.vx = Math.cos(angle) * power * MAX_SPEED;
  cue.vy = Math.sin(angle) * power * MAX_SPEED;
  s.hand = false;
  s.kitchen = false;
  return { spin, call, pockets: {}, rail: false, railed: [], first: null, potted: [], onEight: !!s.groups && !left(s, s.groups[s.turn]) };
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
      shot.potted.push(b.id); shot.pockets[b.id] = POCKETS.findIndex((p) => Math.hypot(b.x - p.x, b.y - p.y) < p.r); onSound(120, 1);
      continue;
    }
    for (const [pos, vel, half] of [['x', 'vx', W / 2 - R], ['y', 'vy', H / 2 - R]])
      if (Math.abs(b[pos]) > half) {
        b[pos] = Math.sign(b[pos]) * half; b[vel] *= -0.84;
        if (!b.id && shot.spin?.x && !shot.sideUsed) { // side spin kicks off the first cushion
          shot.sideUsed = true;
          const kick = shot.spin.x * 0.35 * Math.abs(b[vel]) * Math.sign(b[pos]);
          if (pos === 'x') b.vy += kick; else b.vx -= kick;
        }
        if (shot.first !== null) {
          shot.rail = true;
          if (b.id && !shot.railed.includes(b.id)) shot.railed.push(b.id);
        }
        onSound(180, Math.abs(b[vel]) / 200);
      }
  }
  for (let i = 0; i < 16; i++)
    for (let j = i + 1; j < 16; j++) {
      const a = balls[i], b = balls[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (!d || d >= 2 * R) continue;
      const opening = !i && shot.first === null, ux = a.vx, uy = a.vy;
      if (opening) shot.first = b.id;
      const nx = dx / d, ny = dy / d, o = (2 * R - d) / 2;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      const p = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (p <= 0) continue;
      const k = p * 0.98;
      a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny;
      if (opening && shot.spin?.y) { // top spin follows through, back spin draws
        a.vx += ux * 0.45 * shot.spin.y; a.vy += uy * 0.45 * shot.spin.y;
      }
      onSound(900, p / 200);
    }
  return balls.some((b) => !b.out && (b.vx || b.vy));
}

export function finish(s, shot) {
  s.shots = (s.shots || 0) + 1;
  const me = s.turn, cue = s.balls[0];
  const mine = (id) => id !== 0 && id !== 8 && (!s.groups || (id > 8) === !!s.groups[me]);
  const legal = shot.first !== null && (shot.onEight ? shot.first === 8 : mine(shot.first));
  const classic = s.rules === 'classic';
  const opening = s.breaking;
  // Classic: after contact, a ball must be potted or reach a cushion.
  const noRail = classic && !opening && !shot.rail && !shot.potted.length;
  const foul = cue.out || !legal || noRail;
  const badBreak = classic && opening && !shot.potted.length && shot.railed.length < 4;
  const wrongPocket = classic && shot.potted.includes(8) && shot.call >= 0 && shot.call !== shot.pockets[8];
  if (shot.potted.includes(8)) {
    if (s.breaking) {
      let x = 45;
      while (!fits(s, x, 0) && x > -90) x -= 1;
      Object.assign(s.balls[8], { x, y: 0, out: false });
    } else {
      s.winner = shot.onEight && !foul && !wrongPocket ? me : 1 - me;
      s.reason = !shot.onEight ? 'The 8-ball was potted too early' : wrongPocket ? '8-ball in the wrong pocket' : foul ? 'Foul on the 8-ball' : 'Table cleared and 8-ball potted';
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
  if (!keep || badBreak) s.turn = 1 - me;
  if (foul) {
    let x = -50;
    while (!fits(s, x, 0) && x > -97) x -= 1;
    Object.assign(cue, { x, y: 0, out: false, vx: 0, vy: 0 });
    s.hand = true;
    s.kitchen = classic && opening && cue.x <= -50;
  }
  if (!classic && s.shots >= 40) { // shot limit: fewer balls left wins, level is a draw
    const [a, b] = s.groups ? s.groups.map((g) => left(s, g)) : [0, 0];
    s.winner = a === b ? -1 : a < b ? 0 : 1;
    s.msg = s.winner < 0 ? 'Draw!' : `Player ${s.winner + 1} wins on balls!`;
    return;
  }
  const why = s.kitchen ? 'Scratch on the break. Ball in hand behind the line. ' : noRail ? 'Foul: no cushion. Ball in hand. ' : 'Foul! Ball in hand. ';
  s.msg = (foul ? why : badBreak ? 'Weak break. ' : keep ? 'Nice shot. ' : '') + `Player ${s.turn + 1}'s turn`;
}

export const turnLimit = (s) => (s.breaking ? 30 : 30);
export function skipTurn(s) { // timeout: lose the turn, no ball in hand
  s.turn = 1 - s.turn;
  s.hand = false;
  s.kitchen = false;
  s.skips = (s.skips || 0) + 1;
  s.msg = `Time's up! Turn skipped. Player ${s.turn + 1}'s turn`;
}