import { cloneState, frontierColors, GameState, LevelDef, newState, runToStable, status, tap } from './game';

export interface SolveResult {
  solved: boolean;
  nodes: number;
}

/**
 * Depth-first search over which lane to tap next. After each tap it waits until
 * the board settles, which the player can always do too, so a solution found
 * here is one a real player can play.
 */
export function solve(def: LevelDef, budget = 4000): SolveResult {
  const seen = new Set<string>();
  let nodes = 0;

  const key = (s: GameState) =>
    s.lanes.map((l) => l.length).join(',') + '|' + s.slots.map((u) => (u ? `${u.id}:${u.left}` : '-')).join(',');

  const dfs = (s: GameState): boolean => {
    if (s.remaining === 0) return true;
    if (++nodes > budget) return false;
    const k = key(s);
    if (seen.has(k)) return false;
    seen.add(k);
    if (!s.slots.includes(null)) return false;

    const front = frontierColors(s);
    const tried = new Set<string>();
    const options: { lane: number; score: number }[] = [];
    s.lanes.forEach((l, i) => {
      const u = l[0];
      if (!u) return;
      const sig = `${u.color}:${u.cap}:${l.length}`;
      if (tried.has(sig)) return;
      tried.add(sig);
      options.push({ lane: i, score: front.get(u.color) ?? 0 });
    });
    options.sort((a, b) => b.score - a.score);

    for (const o of options) {
      const s2 = cloneState(s);
      tap(s2, o.lane);
      runToStable(s2);
      const st = status(s2);
      if (st === 'won') return true;
      if (st === 'lost') continue;
      if (dfs(s2)) return true;
      if (nodes > budget) return false;
    }
    return false;
  };

  const s = newState(def);
  return { solved: dfs(s), nodes };
}
