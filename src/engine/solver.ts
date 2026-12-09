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

  // The board itself is part of the key: in Pour, the same taps in a different
  // order leave the sand in a different shape.
  const key = (s: GameState) => {
    let h = 2166136261;
    for (let i = 0; i < s.cells.length; i++) h = Math.imul(h ^ (s.cells[i] + 2), 16777619);
    return s.lanes.map((l) => l.length).join(',') + '|' + s.slots.map((u) => (u ? `${u.id}:${u.left}` : '-')).join(',') + '|' + (h >>> 0);
  };

  const dfs = (s: GameState): boolean => {
    if (s.remaining === 0) return true;
    if (++nodes > budget) return false;
    const k = key(s);
    if (seen.has(k)) return false;
    seen.add(k);
    if (!s.slots.includes(null)) return false;

    const front = frontierColors(s);
    const options: { lane: number; score: number; id: number; sig: string }[] = [];
    s.lanes.forEach((l, i) => {
      const u = l[0];
      if (!u) return;
      options.push({ lane: i, score: front.has(u.color) ? 1 : 0, id: u.id, sig: `${u.color}:${u.cap}:${l.length}` });
    });
    // Units the generator peeled earlier usually belong earlier; reachable colors first.
    options.sort((a, b) => b.score - a.score || a.id - b.id);
    // Look-alike units are tried once, keeping the earliest: units take in the
    // order they were sent out, so the earliest is the one the plan expects.
    const tried = new Set<string>();

    for (const o of options) {
      if (tried.has(o.sig)) continue;
      tried.add(o.sig);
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
