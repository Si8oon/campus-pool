// lib/league.js
import { createRoom, getRoom, saveRoom } from './rooms';

export const DEADLINE = 7 * 24 * 60 * 60 * 1000; // 7 days

export function fixturesFor(n) {
  const round1 = [];
  const round2 = [];
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      round1.push({ a, b, winner: null, game: null });
      // Round 2 (Premier League style: everyone plays everyone twice, reversed home/away)
      round2.push({ a: b, b: a, winner: null, game: null });
    }
  }
  return [...round1, ...round2];
}

export function standings(names, fixtures) {
  const table = names.map((name, i) => ({
    i,
    name,
    played: 0,
    won: 0,
    lost: 0,
    points: 0,
  }));

  for (const f of fixtures) {
    if (f.winner === null) continue;
    const winnerIdx = f.winner;
    const loserIdx = winnerIdx === f.a ? f.b : f.a;

    table[winnerIdx].played++;
    table[winnerIdx].won++;
    table[winnerIdx].points += 3;

    table[loserIdx].played++;
    table[loserIdx].lost++;
  }

  return table.sort((x, y) => y.points - x.points || y.won - x.won || x.name.localeCompare(y.name));
}

export async function getLeague(id) {
  return getRoom('league:' + id);
}

export async function createLeague(id, data) {
  await createRoom('league:' + id, data);
}

export async function saveLeague(id, data, rev) {
  return saveRoom('league:' + id, data, rev);
}