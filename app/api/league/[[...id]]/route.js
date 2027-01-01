import { randomUUID } from 'crypto';
import {
  getLeague,
  createLeague,
  saveLeague,
  fixturesFor,
  standings,
  DEADLINE,
} from '../../../../lib/league';
import { createRoom, getRoom, saveRoom } from '../../../../lib/rooms';
import { newGame, left } from '../../../../lib/sim';

const fail = (status, error) => Response.json({ error }, { status });
const short = () => randomUUID().replaceAll('-', '').slice(0, 10);

// Read finished (or expired) matches into the fixture list.
async function settle(league) {
  let changed = false;
  const expired = league.startedAt && Date.now() > league.startedAt + DEADLINE;
  for (const f of league.fixtures) {
    if (f.winner !== null || !f.game) continue;
    const s = (await getRoom(f.game.id))?.data.state;
    if (!s) continue;
    const seat = s.winner ?? (expired && s.shots ? 1 - s.turn : null);
    if (seat === null || seat < 0) continue;
    f.winner = seat ? f.b : f.a;
    f.margin = s.groups ? left(s, s.groups[1 - seat]) : 0;
    changed = true;
  }
  return changed;
}

function view(id, league, me, extra) {
  const names = league.players.map((p) => p.name);
  const done = league.fixtures.every((f) => f.winner !== null);
  return Response.json({
    id,
    name: league.name,
    me,
    startedAt: league.startedAt,
    deadline: league.startedAt && league.startedAt + DEADLINE,
    done,
    players: league.players.map((p) => ({
      name: p.name,
      joined: !!p.token,
      resetAt: p.resetAt,
      invite: me === 0 && !p.token ? p.key : undefined,
    })),
    fixtures: league.fixtures.map(({ a, b, winner, game }) => ({
      a,
      b,
      winner,
      started: !!game,
    })),
    table: standings(names, league.fixtures),
    ...extra,
  });
}

export async function POST(request, { params }) {
  const id = (await params).id?.[0];
  const body = await request.json().catch(() => ({}));

  if (!id) {
    const names = (Array.isArray(body.names) ? body.names : [])
      .map((n) => String(n).trim().slice(0, 16));
    if (
      names.length < 3 ||
      names.length > 8 ||
      names.some((n) => !n) ||
      new Set(names.map((n) => n.toLowerCase())).size !== names.length
    )
      return fail(400, 'Enter 3 to 8 different nicknames');

    const token = randomUUID();
    const newId = short();
    const players = names.map((name, i) => ({
      name,
      token: i ? null : token,
      key: i ? short() : null,
    }));

    await createLeague(newId, {
      name: String(body.name || 'Campus League').trim().slice(0, 30),
      players,
      fixtures: fixturesFor(names.length),
      startedAt: null,
    });

    return Response.json({ id: newId, token });
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await getLeague(id);
    if (!row) return fail(404, 'League not found');
    const league = row.data;
    let me = body.token ? league.players.findIndex((p) => p.token === body.token) : -1;
    let changed = await settle(league);
    let extra = {};

    if (body.action === 'view') {
      if (me < 0) return fail(403, 'Open your own invite link to see this league');
      if (changed && !(await saveLeague(id, league, row.rev))) continue;
      return view(id, league, me, extra);
    }

    if (body.action === 'delete') {
      if (me !== 0) return fail(403, 'Only the host can delete the league');
      const { deleteRoom } = await import('../../../../lib/rooms');
      if (deleteRoom) {
        await deleteRoom('league:' + id);
        return Response.json({ deleted: true });
      }
      // Fallback if deleteRoom isn't implemented in lib/rooms.js: mark as deleted
      league.deleted = true;
      await saveLeague(id, league, row.rev);
      return Response.json({ deleted: true });
    }

    if (body.action === 'peek' || body.action === 'claim') {
      const slot = league.players.findIndex((p) => p.key && p.key === body.key);
      if (slot < 0) return fail(403, 'This invite has already been used or replaced');
      if (body.action === 'peek')
        return Response.json({ invitee: league.players[slot].name, name: league.name });

      const token = randomUUID();
      Object.assign(league.players[slot], { token, key: null });
      if (league.players.every((p) => p.token)) league.startedAt ||= Date.now();
      me = slot;
      changed = true;
      extra = { token };
    } else if (me < 0) {
      return fail(403, 'Open your own invite link to see this league');
    } else if (body.action === 'reset') {
      const p = league.players[body.index];
      if (me !== 0 || !body.index || !p)
        return fail(403, 'Only the host can reset a friend');
      Object.assign(p, { token: null, key: short(), resetAt: Date.now() });
      changed = true;
    } else if (body.action === 'play') {
      const f = league.fixtures[body.index];
      if (!league.startedAt || !f || (f.a !== me && f.b !== me) || f.winner !== null)
        return fail(403, 'You cannot play that match now');

      if (!f.game) {
        // Shuffle who breaks first so host doesn't always start
        const aStarts = Math.random() < 0.5;
        const first = aStarts ? f.a : f.b;
        const second = aStarts ? f.b : f.a;
        const seat0 = randomUUID();
        const seat1 = randomUUID();

        const state = newGame('classic');
        state.timer = false;
        state.turn = 0; // seat 0 is always the starter

        f.game = { id: short(), seats: [seat0, seat1], first, second };

        await createRoom(f.game.id, {
          state,
          players: [seat0, seat1],
          names: [league.players[first].name, league.players[second].name],
          version: 0,
          last: null,
        });

        changed = true;
      }

      const seatIndex = f.game.first === me ? 0 : 1;
      extra = { game: f.game.id, seatToken: f.game.seats[seatIndex] };
    }

    if (!changed || (await saveLeague(id, league, row.rev)))
      return view(id, league, me, extra);
  }

  return fail(409, 'Busy, try again');
}