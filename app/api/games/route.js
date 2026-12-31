import { createRoom } from '../../../lib/rooms';
import { newGame } from '../../../lib/sim';

export async function POST() {
  const id = Math.random().toString(36).slice(2, 8);
  await createRoom(id, { state: newGame(), players: [], version: 0, last: null });
  return Response.json({ id });
}
// Vercel adds this header from the visitor's IP. It is empty on localhost, and nothing is stored.
export async function GET(request) {
  return Response.json({ country: request.headers.get('x-vercel-ip-country') || null });
}