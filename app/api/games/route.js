import { createRoom } from '../../../lib/rooms';
import { newGame } from '../../../lib/sim';

export async function POST(request) {
  const { rules, timer } = await request.json().catch(() => ({}));
  const id = Math.random().toString(36).slice(2, 8);
  const state = newGame(rules === 'arcade' ? 'arcade' : 'classic');
  state.timer = timer === true;
  await createRoom(id, { state, players: [], version: 0, last: null });
  return Response.json({ id });
}