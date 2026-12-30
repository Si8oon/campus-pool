// Saved in this browser only, so it can be edited: move to the server before coins matter.
export const getCoins = () => { try { return Number(localStorage.getItem('coins') ?? 100); } catch { return 100; } };
export const addCoins = (n) => { try { localStorage.setItem('coins', Math.max(0, getCoins() + n)); } catch {} };

export const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
export const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

export const getStats = () => read('stats', { wins: 0, losses: 0, draws: 0, streak: 0 });
export function record(result) { // 'wins' | 'losses' | 'draws'
  const s = getStats();
  s[result]++;
  s.streak = result === 'wins' ? s.streak + 1 : 0;
  write('stats', s);
}
export const rank = (wins) => (wins >= 30 ? 'Campus Legend' : wins >= 15 ? 'Hall Champion' : wins >= 5 ? 'Cue Master' : 'Fresher');

// Daily reward grows by 5 for each day in a row, from 25 up to 50.
export function dailyReward() {
  const day = (ago) => new Date(Date.now() - ago * 864e5).toDateString();
  const d = read('daily', { last: '', days: 0 });
  const ready = d.last !== day(0);
  const days = ready ? (d.last === day(1) ? d.days + 1 : 1) : d.days;
  return { ready, days, amount: Math.min(50, 20 + days * 5) };
}
export function claimDaily() {
  const r = dailyReward();
  if (!r.ready) return;
  write('daily', { last: new Date().toDateString(), days: r.days });
  addCoins(r.amount);
}
