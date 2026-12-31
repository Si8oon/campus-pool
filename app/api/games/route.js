import { createRoom } from '../../../lib/rooms';
import { newGame } from '../../../lib/sim';

export async function POST(request) {
  const { rules } = await request.json().catch(() => ({}));
  const id = Math.random().toString(36).slice(2, 8);
  await createRoom(id, { state: newGame(rules === 'arcade' ? 'arcade' : 'classic'), players: [], version: 0, last: null });
  return Response.json({ id });
}