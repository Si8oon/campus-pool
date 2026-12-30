// Uses Supabase when its env variables are set, otherwise server memory (local testing).
const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SECRET_KEY;
const memory = (globalThis.poolRooms ||= new Map());

async function db(query, options = {}) {
  const headers = { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=representation' };
  if (KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${KEY}`; // legacy service_role key
  const res = await fetch(`${URL_}/rest/v1/pool_rooms${query}`, { ...options, headers, cache: 'no-store' });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function createRoom(id, data) {
  if (!URL_ || !KEY) return void memory.set(id, { data, rev: 0 });
  await db('', { method: 'POST', body: JSON.stringify({ id, data, rev: 0 }) });
}

export async function getRoom(id) {
  if (!URL_ || !KEY) return structuredClone(memory.get(id));
  return (await db(`?id=eq.${encodeURIComponent(id)}&select=data,rev`))[0];
}

// Saves only if nobody else saved since we read, so a double tap cannot record two shots.
export async function saveRoom(id, data, rev) {
  if (!URL_ || !KEY) {
    if (memory.get(id)?.rev !== rev) return false;
    memory.set(id, { data, rev: rev + 1 });
    return true;
  }
  const rows = await db(`?id=eq.${encodeURIComponent(id)}&rev=eq.${rev}`, { method: 'PATCH', body: JSON.stringify({ data, rev: rev + 1 }) });
  return rows.length === 1;
}
