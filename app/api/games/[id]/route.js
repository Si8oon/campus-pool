import { getRoom, saveRoom } from '../../../../lib/rooms';
import { strike, step, finish, fits } from '../../../../lib/sim';

const view = (room, extra) => Response.json({ state: room.state, version: room.version, last: room.last, joined: room.players.length, ...extra });
const fail = (status, error) => Response.json({ error }, { status });

export async function GET(_, { params }) {
  const room = (await getRoom((await params).id))?.data;
  return room ? view(room) : fail(404, 'Game not found');
}

export async function POST(request, { params }) {
  const { id } = await params;
  const row = await getRoom(id);
  const room = row?.data;
  if (!room) return fail(404, 'Game not found');
  const { token, shot } = await request.json();
  let seat = room.players.indexOf(token);

  if (!shot) { // join, or rejoin after a refresh
    if (seat < 0) {
      if (room.players.length >= 2) return fail(403, 'This game is full');
      seat = room.players.push(Math.random().toString(36).slice(2)) - 1;
      if (!(await saveRoom(id, room, row.rev))) return fail(409, 'Busy, try again');
    }
    return view(room, { seat, token: room.players[seat] });
  }

  const s = room.state;
  const { angle, power, x, y } = shot;
  if (seat < 0 || room.players.length < 2 || s.turn !== seat || s.winner !== null) return fail(403, 'Not your turn');
  if (!Number.isFinite(angle) || !(power > 0 && power <= 1)) return fail(400, 'Bad shot');
  if (s.hand && Number.isFinite(x) && Number.isFinite(y) && fits(s, x, y)) Object.assign(s.balls[0], { x, y });

  const before = structuredClone(s.balls);
  const run = strike(s, angle, power);
  for (let i = 0; i < 100000 && step(s.balls, run); i++);
  finish(s, run);
  room.last = { before, angle, power };
  room.version++;
  if (!(await saveRoom(id, room, row.rev))) return fail(409, 'Shot already recorded');
  return view(room);
}
