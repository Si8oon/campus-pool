import { getRoom, saveRoom } from '../../../../lib/rooms';
import { strike, step, finish, fits, skipTurn, turnLimit } from '../../../../lib/sim';

const view = (room, extra) => Response.json({ state: room.state, version: room.version, last: room.last, chat: room.chat || [], joined: room.players.length, names: room.names, ...extra });
const fail = (status, error) => Response.json({ error }, { status });

export async function GET(_, { params }) {
  const room = (await getRoom((await params).id))?.data;
  return room ? view(room) : fail(404, 'Game not found');
}

export async function POST(request, { params }) {
  const { id } = await params;
  const body = await request.json();
  // If someone else saved first (a chat message, say), read again and retry.
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await getRoom(id);
    if (!row) return fail(404, 'Game not found');
    const room = row.data;
    const { response, changed } = apply(room, body);
    if (!changed || (await saveRoom(id, room, row.rev))) return response();
  }
  return fail(409, 'Busy, try again');
}

function apply(room, { token, shot, text, timeout }) {
  const stop = (status, error) => ({ response: () => fail(status, error) });
  let seat = room.players.indexOf(token);

  if (typeof text === 'string') { // chat
    const clean = text.trim().slice(0, 120);
    if (seat < 0 || !clean) return stop(403, 'Cannot send');
    const chat = room.chat || [];
    room.chat = [...chat, { id: (chat.at(-1)?.id || 0) + 1, seat, text: clean }].slice(-30);
    return { response: () => view(room), changed: true };
  }

  if (timeout) {
    // Your own clock may expire on time; the other player gets to report it 10s later.
    const s = room.state;
    const late = (Date.now() - (room.turnAt || Date.now())) / 1000 - turnLimit(s);
    const skip = s.timer && seat >= 0 && room.players.length === 2 && s.winner === null && late >= (s.turn === seat ? -1 : 10);
    if (skip) { skipTurn(s); room.turnAt = Date.now(); room.last = null; room.version++; }
    return { response: () => view(room), changed: skip };
  }

  if (!shot) { // join, or rejoin after a refresh
    let changed = false;
    if (seat < 0) {
      if (room.players.length >= 2) return stop(403, 'This game is full');
      seat = room.players.push(Math.random().toString(36).slice(2)) - 1;
      room.turnAt = Date.now();
      changed = true;
    }
    return { response: () => view(room, { seat, token: room.players[seat] }), changed };
  }

  const s = room.state;
  const { angle, power, x, y } = shot;
  const clamp = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  const spin = { x: clamp(shot.spin?.x), y: clamp(shot.spin?.y) };
  const call = Number.isInteger(shot.call) && shot.call >= 0 && shot.call < 6 ? shot.call : null;
  if (seat < 0 || room.players.length < 2 || s.turn !== seat || s.winner !== null) return stop(403, 'Not your turn');
  if (!Number.isFinite(angle) || !(power > 0 && power <= 1)) return stop(400, 'Bad shot');
  if (s.hand && Number.isFinite(x) && Number.isFinite(y) && fits(s, x, y)) Object.assign(s.balls[0], { x, y });

  const before = structuredClone(s.balls);
  const run = strike(s, angle, power, call, spin);
  for (let i = 0; i < 100000 && step(s.balls, run); i++);
  finish(s, run);
  room.last = { before, angle, power, call, spin };
  room.version++;
  room.turnAt = Date.now();
  return { response: () => view(room), changed: true };
}