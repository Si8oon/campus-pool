import { createRoom } from '../../../lib/rooms';
import { newGame } from '../../../lib/sim';

export async function POST() {
  const id = Math.random().toString(36).slice(2, 8);
  await createRoom(id, { state: newGame(), players: [], version: 0, last: null });
  return Response.json({ id });
}
