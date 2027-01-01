// League storage (Supabase, or server memory locally) and table maths.
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SECRET_KEY;
const memory = (globalThis.poolLeagues ||= new Map());
export const DEADLINE = 5 * 864e5;

async function db(query, options = {}) {
  const headers = { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=representation' };
  if (KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${KEY}`;
  const res = await fetch(`${URL_}/rest/v1/pool_leagues${query}`, { ...options, headers, cache: 'no-store' });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  return res.json();
}
export async function getLeague(id) {
  if (!URL_ || !KEY) return structuredClone(memory.get(id));
  return (await db(`?id=eq.${encodeURIComponent(id)}&select=data,rev`))[0];
}
export async function createLeague(id, data) {
  if (!URL_ || !KEY) return void memory.set(id, { data, rev: 0 });
  await db('', { method: 'POST', body: JSON.stringify({ id, data, rev: 0 }) });
}
export async function saveLeague(id, data, rev) { // only if nobody saved since we read
  if (!URL_ || !KEY) {
    if (memory.get(id)?.rev !== rev) return false;
    memory.set(id, { data, rev: rev + 1 });
    return true;
  }
  return (await db(`?id=eq.${encodeURIComponent(id)}&rev=eq.${rev}`, { method: 'PATCH', body: JSON.stringify({ data, rev: rev + 1 }) })).length === 1;
}

export const fixturesFor = (n) => {
  const list = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) list.push({ a, b, game: null, winner: null, margin: 0 });
  return list;
};

// Points, then head-to-head, then how many balls beaten opponents still had.
export function standings(names, fixtures) {
  const rows = names.map((name, i) => ({ i, name, played: 0, won: 0, lost: 0, points: 0, margin: 0 }));
  for (const f of fixtures) {
    if (f.winner === null) continue;
    const win = rows[f.winner], lose = rows[f.winner === f.a ? f.b : f.a];
    win.played++; lose.played++; win.won++; lose.lost++; win.points += 3; win.margin += f.margin;
  }
  const beat = (x, y) => fixtures.some((f) => f.winner === x && (f.a === y || f.b === y));
  const tied = (p) => rows.filter((r) => r.points === p).length;
  return rows.sort((x, y) => y.points - x.points
    || (tied(x.points) === 2 ? (beat(x.i, y.i) ? -1 : beat(y.i, x.i) ? 1 : 0) : 0) // head-to-head only for two-way ties
    || y.margin - x.margin);
}