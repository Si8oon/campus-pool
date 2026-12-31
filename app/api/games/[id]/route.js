import { getRoom, saveRoom } from '../../../../lib/rooms';
import { strike, step, finish, fits } from '../../../../lib/sim';

const view = (room, extra) => Response.json({ state: room.state, version: room.version, last: room.last, chat: room.chat || [], joined: room.players.length, ...extra });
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

function apply(room, { token, shot, text }) {
  const stop = (status, error) => ({ response: () => fail(status, error) });
  let seat = room.players.indexOf(token);

  if (typeof text === 'string') { // chat
    const clean = text.trim().slice(0, 120);
    if (seat < 0 || !clean) return stop(403, 'Cannot send');
    const chat = room.chat || [];
    room.chat = [...chat, { id: (chat.at(-1)?.id || 0) + 1, seat, text: clean }].slice(-30);
    return { response: () => view(room), changed: true };
  }

  if (!shot) { // join, or rejoin after a refresh
    let changed = false;
    if (seat < 0) {
      if (room.players.length >= 2) return stop(403, 'This game is full');
      seat = room.players.push(Math.random().toString(36).slice(2)) - 1;
      changed = true;
    }
    return { response: () => view(room, { seat, token: room.players[seat] }), changed };
  }

  const s = room.state;
  const { angle, power, x, y } = shot;
  const call = Number.isInteger(shot.call) && shot.call >= 0 && shot.call < 6 ? shot.call : null;
  if (seat < 0 || room.players.length < 2 || s.turn !== seat || s.winner !== null) return stop(403, 'Not your turn');
  if (!Number.isFinite(angle) || !(power > 0 && power <= 1)) return stop(400, 'Bad shot');
  if (s.hand && Number.isFinite(x) && Number.isFinite(y) && fits(s, x, y)) Object.assign(s.balls[0], { x, y });

  const before = structuredClone(s.balls);
  const run = strike(s, angle, power, call);
  for (let i = 0; i < 100000 && step(s.balls, run); i++);
  finish(s, run);
  room.last = { before, angle, power, call };
  room.version++;
  return { response: () => view(room), changed: true };
}